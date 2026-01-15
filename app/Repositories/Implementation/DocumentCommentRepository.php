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


    public function create(array $attributes)
    {
        $comment = parent::create($attributes);

        try {
            $documentId = $comment->documentId;
            $versionId = $comment->versionId ?? null;

            $recipientIds = [];
            if ($versionId) {
                $versionCreatorId = \App\Models\DocumentVersions::where('id', $versionId)->value('createdBy');
                if ($versionCreatorId) { $recipientIds[] = $versionCreatorId; }
            }
            $documentCreatorId = \App\Models\Documents::where('id', $documentId)->value('createdBy');
            if ($documentCreatorId) { $recipientIds[] = $documentCreatorId; }
           
            $recipientIds = array_values(array_unique(array_filter($recipientIds, function($id) {
                $me = optional(auth()->user())->id ?? null;
                return $id && $id !== $me;
            })));

            $sender = \App\Models\Users::find(optional(auth()->user())->id ?? null);
            $senderName = $sender ? trim(($sender->firstName ?? '') . ' ' . ($sender->lastName ?? '')) : 'Someone';

            // Fetch metadata for richer notification text
            $doc = \App\Models\Documents::with('categories')->find($documentId);
            $categoryName = optional(optional($doc)->categories)->name;

            $originalName = null;
            if ($versionId) {
                $ver = \App\Models\DocumentVersions::find($versionId);
                $originalName = $ver ? ($ver->originalName ?? null) : null;
            }

            $displayName = $originalName ?: (optional($doc)->name ?? null);

            // Compose message with HTML formatting; frontend renders via [innerHTML]
            $message = '<b>' . e($senderName) . '</b> commented on your document submission';
            if ($displayName) {
                $message .= ' named "<b>' . e($displayName) . '</b>"';
            }
            if ($categoryName) {
                $message .= ' in the <b>' . e($categoryName) . '</b> category';
            }
            // Append version token for deep-linking; frontend hides this token in UI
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
                } catch (\Throwable $t) {}
            }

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
            } catch (\Throwable $t) {}

            try {
                foreach ($recipientIds as $recipientId) {
                    \App\Models\DocumentAuditTrails::create([
                        'documentId' => $documentId,
                        'operationName' => 'CommentAdded',
                        'assignToUserId' => $recipientId,
                        'createdDate' => now(),
                    ]);
                }
            } catch (\Throwable $t) {}

        } catch (\Throwable $t) {
 
        }

        return $comment;
    }
}
