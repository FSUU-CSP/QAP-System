<?php

namespace App\Repositories\Implementation;

use App\Models\DocumentTokens;
use App\Models\Documents;
use App\Models\DocumentVersions;
use Carbon\Carbon;
use Ramsey\Uuid\Uuid;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\DocumentTokenRepositoryInterface;

//use Your Model

/**
 * Class UserRepository.
 */
class DocumentTokenRepository extends BaseRepository implements DocumentTokenRepositoryInterface
{
    /**
     * @var Model
     */
    protected $model;

    /**
     * Class constructor
     *
 
     * @param Model $model
     */


    public static function model()
    {
        return DocumentTokens::class;
    }

    public function getDocumentToken($id)
    {
        // Resolve provided id to a parent document id (supports version id or document id)
        $documentId = $id;
        if (!Documents::where('id', $documentId)->exists()) {
            $version = DocumentVersions::where('id', $documentId)->first();
            if ($version) {
                $documentId = $version->documentId;
            }
        }

        // If after resolution the document still doesn't exist, fail gracefully
        if (!Documents::where('id', $documentId)->exists()) {
            return null;
        }

        // Reuse existing non-expiring token, otherwise create one
        $existing = DocumentTokens::where('documentId', $documentId)->first();
        if ($existing) {
            return (string) $existing->token;
        }

        $token = Uuid::uuid4();
        $model = DocumentTokens::create([
            'documentId' => $documentId,
            'createdDate' => Carbon::now(),
            'token' => $token,
        ]);
        $model->save();

        return $token->toString();
    }

    public function deleteDocumentToken($token)
    {
        $model = DocumentTokens::where('token', '=', $token);

        if ($model != null) {
            $model->delete();
        }
        return true;
    }

    public function getDocumentPathByToken($id, $request)
    {
        $token = $request->input('token');
        if (!$token) {
            return false;
        }

        // Accept either a document id or a version id and resolve to the parent document id
        $documentId = $id;
        if (!Documents::where('id', $documentId)->exists()) {
            $version = DocumentVersions::where('id', $documentId)->first();
            if ($version) {
                $documentId = $version->documentId;
            }
        }

        if (!Documents::where('id', $documentId)->exists()) {
            return false;
        }

        return DocumentTokens::where('token', '=', $token)
            ->where('documentId', '=', $documentId)
            ->exists();
    }
}
