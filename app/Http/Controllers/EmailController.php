<?php

namespace App\Http\Controllers;

use App\Models\EmailSMTPSettings;
use App\Models\Documents;
use App\Repositories\Contracts\SendEmailRepositoryInterface;
use App\Repositories\Contracts\EmailRepositoryInterface;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use App\Repositories\Exceptions\RepositoryException;

class EmailController extends Controller
{
    private $sendEmailRepository;
    private $emailRepository;

    public function __construct(
        SendEmailRepositoryInterface $sendEmailRepository,
        EmailRepositoryInterface $emailRepository
    ) {
        $this->sendEmailRepository = $sendEmailRepository;
        $this->emailRepository = $emailRepository;
    }

    public function sendEmail(Request $request)
    {
        $defaultSMTP = EmailSMTPSettings::where('isDefault', 1)->first();
        if ($defaultSMTP == null) {
            return response()->json([
                'status' => 'Error',
                'message' => 'Default SMTP configuration does not exist.',
            ], 422);
        }

        $email = Auth::parseToken()->getPayload()->get('email');

        if ($email == null) {
            throw new RepositoryException('Email does not exist.');
        }

        // Persist record for audit/history (mark as sent immediately)
        $request['fromEmail'] = $defaultSMTP->userName;
        $request['isSend'] = true;
        $this->sendEmailRepository->create($request->all());

        // Build immediate send payload
        $sendEmailObject = [
            'to_address' => $request->get('email'),
            'subject' => $request->get('subject'),
            'message' => $request->get('message'),
        ];

        // Attach document if exists and accessible
        $documentId = $request->get('documentId');
        if (!empty($documentId)) {
            $document = Documents::where('id', $documentId)->first();
            if ($document) {
                $fileupload = $document->url;
                $location = $document->location ?? 'local';
                try {
                    if (Storage::disk($location)->exists($fileupload)) {
                        $filename = pathinfo($document->name, PATHINFO_FILENAME);
                        $ext = pathinfo($document->url, PATHINFO_EXTENSION);
                        $sendEmailObject['path'] = Storage::path($fileupload);
                        $sendEmailObject['mime_type'] = Storage::mimeType($fileupload);
                        $sendEmailObject['file_name'] = $filename . '.' . $ext;
                        $sendEmailObject['location'] = $location;
                        $sendEmailObject['doc_url'] = $document->url;
                    }
                } catch (\Throwable $t) {
                    // Silently ignore attachment issues; email still goes without attachment
                }
            }
        }

        // Send immediately via configured SMTP
        try {
            $this->emailRepository->sendEmail($sendEmailObject);
        } catch (\Throwable $t) {
            return response()->json([
                'status' => 'Error',
                'message' => 'Failed to send email: ' . $t->getMessage(),
            ], 500);
        }

        return response()->json(['status' => 'success'], 201);
    }
}
