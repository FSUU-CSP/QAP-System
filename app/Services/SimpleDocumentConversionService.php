<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Log;
use Dompdf\Dompdf;
use Dompdf\Options;

class SimpleDocumentConversionService
{
    private $supportedImageFormats = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
    private $supportedTextFormats = ['txt', 'rtf'];

    /**
     * Convert uploaded file to PDF
     */
    public function convertToPdf(UploadedFile $file, string $storagePath = 'documents'): array
    {
        try {
            $originalName = $file->getClientOriginalName();
            $extension = strtolower($file->getClientOriginalExtension());
            $fileName = pathinfo($originalName, PATHINFO_FILENAME);
            
            Log::info("Converting file to PDF: {$originalName} (Extension: {$extension})");

            // Check if file is already PDF
            if ($extension === 'pdf') {
                return [
                    'success' => true,
                    'file_path' => $file->store($storagePath),
                    'original_name' => $originalName,
                    'converted' => false,
                    'message' => 'File is already in PDF format'
                ];
            }

            // Determine conversion method based on file type
            $conversionMethod = $this->getConversionMethod($extension);
            
            if (!$conversionMethod) {
                return [
                    'success' => false,
                    'error' => "Unsupported file format: {$extension}",
                    'supported_formats' => array_merge($this->supportedImageFormats, $this->supportedTextFormats)
                ];
            }

            // Perform conversion
            $result = $this->$conversionMethod($file, $fileName, $storagePath);
            
            if ($result['success']) {
                Log::info("Successfully converted {$originalName} to PDF");
            } else {
                Log::error("Failed to convert {$originalName} to PDF: " . $result['error']);
            }

            return $result;

        } catch (\Exception $e) {
            Log::error("PDF conversion error: " . $e->getMessage());
            return [
                'success' => false,
                'error' => 'Conversion failed: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Get conversion method based on file extension
     */
    private function getConversionMethod(string $extension): ?string
    {
        if (in_array($extension, $this->supportedImageFormats)) {
            return 'convertImageToPdf';
        }
        
        if (in_array($extension, $this->supportedTextFormats)) {
            return 'convertTextToPdf';
        }

        return null;
    }

    /**
     * Convert image files to PDF (using base64 encoding)
     */
    private function convertImageToPdf(UploadedFile $file, string $fileName, string $storagePath): array
    {
        try {
            // Check if GD extension is available
            if (!extension_loaded('gd')) {
                // Fallback: Convert to text-based representation
                return $this->convertImageToTextPdf($file, $fileName, $storagePath);
            }
            
            // Get file content and convert to base64
            $fileContent = file_get_contents($file->getRealPath());
            $base64Content = base64_encode($fileContent);
            $mimeType = $file->getMimeType();
            
            // Create data URL
            $dataUrl = "data:{$mimeType};base64,{$base64Content}";
            
            // Create HTML with embedded image
            $html = $this->createImageHtml($dataUrl, $fileName);
            $pdfPath = $this->generatePdfFromHtml($html, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'original_name' => $file->getClientOriginalName(),
                'converted' => true,
                'conversion_type' => 'image_to_pdf',
                'message' => 'Image successfully converted to PDF'
            ];

        } catch (\Exception $e) {
            // If image conversion fails, try text-based fallback
            if (strpos($e->getMessage(), 'GD extension') !== false) {
                return $this->convertImageToTextPdf($file, $fileName, $storagePath);
            }
            
            return [
                'success' => false,
                'error' => 'Image conversion failed: ' . $e->getMessage()
            ];
        }
    }
    
    /**
     * Convert image to text-based PDF (fallback when GD is not available)
     */
    private function convertImageToTextPdf(UploadedFile $file, string $fileName, string $storagePath): array
    {
        try {
            $originalName = $file->getClientOriginalName();
            $fileSize = $file->getSize();
            $mimeType = $file->getMimeType();
            
            // Create a text representation of the image
            $html = $this->createImageTextHtml($fileName, $originalName, $fileSize, $mimeType);
            $pdfPath = $this->generatePdfFromHtml($html, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'original_name' => $originalName,
                'converted' => true,
                'conversion_type' => 'image_to_text_pdf',
                'message' => 'Image converted to text-based PDF (GD extension not available)'
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => 'Image to text conversion failed: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Convert text files to PDF
     */
    private function convertTextToPdf(UploadedFile $file, string $fileName, string $storagePath): array
    {
        try {
            $content = file_get_contents($file->getRealPath());
            $htmlContent = $this->createTextHtml($content, $fileName);
            $pdfPath = $this->generatePdfFromHtml($htmlContent, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'converted' => true,
                'conversion_type' => 'text_to_pdf',
                'message' => 'Text file successfully converted to PDF'
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => 'Text conversion failed: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Generate PDF from HTML content
     */
    private function generatePdfFromHtml(string $htmlContent, string $fileName, string $storagePath): string
    {
        // Configure DomPDF
        $options = new Options();
        $options->set('defaultFont', 'Arial');
        $options->set('isRemoteEnabled', false);
        $options->set('isHtml5ParserEnabled', true);
        $options->set('defaultPaperSize', 'A4');

        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($htmlContent);
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        // Generate unique filename
        $pdfFileName = $fileName . '_converted_' . time() . '.pdf';
        $pdfPath = $storagePath . '/' . $pdfFileName;

        // Store PDF
        Storage::put($pdfPath, $dompdf->output());

        return $pdfPath;
    }

    /**
     * Create HTML for image display
     */
    private function createImageHtml(string $imageDataUrl, string $fileName): string
    {
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset='UTF-8'>
            <title>{$fileName}</title>
            <style>
                body { 
                    margin: 0; 
                    padding: 20px; 
                    font-family: Arial, sans-serif;
                    text-align: center;
                }
                img { 
                    max-width: 100%; 
                    max-height: 90vh;
                    height: auto; 
                    display: block; 
                    margin: 0 auto;
                    border: 1px solid #ddd;
                    box-shadow: 0 4px 8px rgba(0,0,0,0.1);
                }
                .header {
                    margin-bottom: 20px;
                    color: #333;
                    font-size: 18px;
                }
            </style>
        </head>
        <body>
            <div class='header'>Document: {$fileName}</div>
            <img src='{$imageDataUrl}' alt='Converted Image'>
        </body>
        </html>
        ";
    }
    
    /**
     * Create HTML for image text representation (fallback when GD is not available)
     */
    private function createImageTextHtml(string $fileName, string $originalName, int $fileSize, string $mimeType): string
    {
        $fileSizeFormatted = $this->formatFileSize($fileSize);
        $uploadDate = date('Y-m-d H:i:s');
        
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset='UTF-8'>
            <title>{$fileName}</title>
            <style>
                body { 
                    font-family: Arial, sans-serif; 
                    margin: 20px; 
                    line-height: 1.6;
                    color: #333;
                }
                .header {
                    margin-bottom: 30px;
                    color: #333;
                    font-size: 24px;
                    border-bottom: 3px solid #007bff;
                    padding-bottom: 10px;
                }
                .image-info {
                    background: #f8f9fa;
                    padding: 20px;
                    border-radius: 8px;
                    border: 1px solid #dee2e6;
                    margin-bottom: 20px;
                }
                .info-row {
                    display: flex;
                    margin-bottom: 10px;
                    padding: 5px 0;
                }
                .info-label {
                    font-weight: bold;
                    width: 150px;
                    color: #495057;
                }
                .info-value {
                    color: #212529;
                }
                .notice {
                    background: #fff3cd;
                    border: 1px solid #ffeaa7;
                    color: #856404;
                    padding: 15px;
                    border-radius: 5px;
                    margin-top: 20px;
                }
                .icon {
                    font-size: 48px;
                    color: #6c757d;
                    margin: 20px 0;
                }
            </style>
        </head>
        <body>
            <div class='header'>📄 Document: {$fileName}</div>
            
            <div class='icon'>🖼️</div>
            
            <div class='image-info'>
                <div class='info-row'>
                    <div class='info-label'>Original Name:</div>
                    <div class='info-value'>{$originalName}</div>
                </div>
                <div class='info-row'>
                    <div class='info-label'>File Type:</div>
                    <div class='info-value'>{$mimeType}</div>
                </div>
                <div class='info-row'>
                    <div class='info-label'>File Size:</div>
                    <div class='info-value'>{$fileSizeFormatted}</div>
                </div>
                <div class='info-row'>
                    <div class='info-label'>Upload Date:</div>
                    <div class='info-value'>{$uploadDate}</div>
                </div>
            </div>
            
            <div class='notice'>
                <strong>📋 Image Information</strong><br>
                This image file has been converted to a text-based PDF representation. 
                The original image data is preserved in the system, but due to server configuration 
                limitations, the visual image cannot be displayed in this PDF. 
                <br><br>
                <strong>To view the original image:</strong> Please download the file from the document management system.
            </div>
        </body>
        </html>
        ";
    }
    
    /**
     * Format file size in human readable format
     */
    private function formatFileSize(int $bytes): string
    {
        $units = ['B', 'KB', 'MB', 'GB'];
        $bytes = max($bytes, 0);
        $pow = floor(($bytes ? log($bytes) : 0) / log(1024));
        $pow = min($pow, count($units) - 1);
        $bytes /= pow(1024, $pow);
        return round($bytes, 2) . ' ' . $units[$pow];
    }

    /**
     * Create HTML for text content
     */
    private function createTextHtml(string $content, string $fileName): string
    {
        $escapedContent = htmlspecialchars($content);
        $formattedContent = nl2br($escapedContent);

        return "
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset='UTF-8'>
            <title>{$fileName}</title>
            <style>
                body { 
                    font-family: Arial, sans-serif; 
                    margin: 20px; 
                    line-height: 1.6;
                    color: #333;
                }
                .header {
                    margin-bottom: 20px;
                    color: #333;
                    font-size: 18px;
                    border-bottom: 2px solid #007bff;
                    padding-bottom: 10px;
                }
                .content { 
                    white-space: pre-wrap;
                    background: #f8f9fa;
                    padding: 20px;
                    border-radius: 8px;
                    border: 1px solid #dee2e6;
                }
            </style>
        </head>
        <body>
            <div class='header'>Document: {$fileName}</div>
            <div class='content'>{$formattedContent}</div>
        </body>
        </html>
        ";
    }

    /**
     * Get supported file formats
     */
    public function getSupportedFormats(): array
    {
        return [
            'images' => $this->supportedImageFormats,
            'text' => $this->supportedTextFormats,
            'all' => array_merge($this->supportedImageFormats, $this->supportedTextFormats)
        ];
    }
}
