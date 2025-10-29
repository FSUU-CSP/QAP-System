<?php

namespace App\Repositories\Implementation;

use App\Models\DocumentComments;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\DocumentCommentRepositoryInterface;
use Illuminate\Support\Facades\DB;

//use Your Model

/**
 * Class DocumentCommentRepository.
 */
class DocumentCommentRepository extends BaseRepository implements DocumentCommentRepositoryInterface
{
    /**
     * @var Model
     */
    protected $model;
    
    /**
     * BaseRepository constructor..
     *
     *
     * @param Model $model
     */


    public static function model()
    {
        return DocumentComments::class;
    }

    public function getDocumentComment($id)
    {
        $query = DocumentComments::select(['documentComments.*', DB::raw("CONCAT(users.firstName,' ', users.lastName) as createdByName")])
            ->join('users', 'documentComments.createdBy', '=', 'users.id');
        $query = $query->where('documentId', $id);
        // Optional filter by versionId if provided via request()->versionId
        if (request()->has('versionId') && request()->versionId) {
            $query = $query->where('versionId', request()->versionId);
        }

        $results = $query->get();

        return $results;
    }

    public function deleteDocumentComments($id)
    {
        return DocumentComments::destroy($id);
    }

    /**
     * Override create to also emit user notifications for assignees
     */
    public function create(array $attributes)
    {
        $comment = parent::create($attributes);

        try {
            $documentId = $comment->documentId;
            $versionId = $comment->versionId ?? null;

            // Determine recipients to notify:
            // - If commenting on a version, always notify the version submitter (creator)
            // - Always notify the parent document creator as well (e.g., Admin) so admins see unread badges when users comment
            $recipientIds = [];
            if ($versionId) {
                $versionCreatorId = \App\Models\DocumentVersions::where('id', $versionId)->value('createdBy');
                if ($versionCreatorId) { $recipientIds[] = $versionCreatorId; }
            }
            $documentCreatorId = \App\Models\Documents::where('id', $documentId)->value('createdBy');
            if ($documentCreatorId) { $recipientIds[] = $documentCreatorId; }
            // Unique + remove current commenter (avoid self-notify)
            $recipientIds = array_values(array_unique(array_filter($recipientIds, function($id) {
                $me = optional(auth()->user())->id ?? null;
                return $id && $id !== $me;
            })));

            // Create UserNotifications records (unique, excluding the commenter)
            $sender = \App\Models\Users::find(optional(auth()->user())->id ?? null);
            $senderName = $sender ? trim(($sender->firstName ?? '') . ' ' . ($sender->lastName ?? '')) : 'Someone';
            $message = '<b>' . e($senderName) . '</b> commented on your document submission';
            // Embed version identifier for per-version read tracking
            if ($versionId) {
                $message .= ' v:' . $versionId;
            }

            foreach ($recipientIds as $userId) {
                try {
                    \App\Models\UserNotifications::create([
                        'documentId' => $documentId,
                        'userId' => $userId,
                        'message' => $message,
                        'isRead' => false,
                    ]);
                } catch (\Throwable $t) { /* ignore */ }
            }

            // Send email only to the submitter
            try {
                $emails = \App\Models\Users::whereIn('id', $recipientIds)->where('isDeleted', 0)->pluck('email')->toArray();
                if (count($emails) > 0) {
                    $doc = \App\Models\Documents::find($documentId);
                    $subject = 'New Comment on Your Submission: ' . ($doc->name ?? 'Document');
                    $appUrl = config('app.url');
                    $messageEmail = 'A new comment was added to your submission for <strong>' . e($doc->name ?? 'Document') . '</strong>.'
                        . ($appUrl ? ('<br/><a href="' . e($appUrl) . '">Open Application</a>') : '');
                    $emailRepo = app('App\\Repositories\\Contracts\\EmailRepositoryInterface');
                    foreach ($emails as $email) {
                        if (!$email) continue;
                        try { $emailRepo->sendEmail(['to_address' => $email, 'subject' => $subject, 'message' => $messageEmail, 'path' => null, 'location' => null, 'doc_url' => null, 'file_name' => null]); } catch (\Throwable $t) {}
                    }
                }
            } catch (\Throwable $t) { /* ignore */ }

            // Add audit trail for comment creation (one entry per recipient so "to whom user" is populated)
            try {
                foreach ($recipientIds as $recipientId) {
                    \App\Models\DocumentAuditTrails::create([
                        'documentId' => $documentId,
                        'operationName' => 'CommentAdded',
                        'assignToUserId' => $recipientId,
                        'createdDate' => now(),
                    ]);
                }
            } catch (\Throwable $t) { /* ignore */ }

        } catch (\Throwable $t) {
            // Do not break comment creation on notification errors
        }

        return $comment;
    }
}
