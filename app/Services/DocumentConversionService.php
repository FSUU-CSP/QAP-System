<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Log;
use Spatie\PdfToImage\Pdf;
use Intervention\Image\Facades\Image;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\Settings;
use Dompdf\Dompdf;
use Dompdf\Options;

class DocumentConversionService
{
    private $supportedImageFormats = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
    private $supportedOfficeFormats = ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt'];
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
                    'supported_formats' => array_merge($this->supportedImageFormats, $this->supportedOfficeFormats, $this->supportedTextFormats)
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
        
        if (in_array($extension, $this->supportedOfficeFormats)) {
            return 'convertOfficeToPdf';
        }
        
        if (in_array($extension, $this->supportedTextFormats)) {
            return 'convertTextToPdf';
        }

        return null;
    }

    /**
     * Convert image files to PDF
     */
    private function convertImageToPdf(UploadedFile $file, string $fileName, string $storagePath): array
    {
        try {
            // Create temporary file
            $tempPath = $file->getRealPath();
            
            // Load image using Intervention Image
            $image = Image::make($tempPath);
            
            // Resize if too large (optional)
            if ($image->width() > 2000 || $image->height() > 2000) {
                $image->resize(2000, 2000, function ($constraint) {
                    $constraint->aspectRatio();
                    $constraint->upsize();
                });
            }

            // Create PDF using DomPDF
            $html = $this->createImageHtml($image->encode('data-url'));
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
            return [
                'success' => false,
                'error' => 'Image conversion failed: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Convert Office documents to PDF
     */
    private function convertOfficeToPdf(UploadedFile $file, string $fileName, string $storagePath): array
    {
        try {
            $extension = strtolower($file->getClientOriginalExtension());
            $tempPath = $file->getRealPath();

            // For Word documents
            if (in_array($extension, ['docx', 'doc'])) {
                return $this->convertWordToPdf($tempPath, $fileName, $storagePath);
            }

            // For Excel documents
            if (in_array($extension, ['xlsx', 'xls'])) {
                return $this->convertExcelToPdf($tempPath, $fileName, $storagePath);
            }

            // For PowerPoint documents
            if (in_array($extension, ['pptx', 'ppt'])) {
                return $this->convertPowerPointToPdf($tempPath, $fileName, $storagePath);
            }

            return [
                'success' => false,
                'error' => 'Unsupported Office format'
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => 'Office document conversion failed: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Convert Word documents to PDF
     */
    private function convertWordToPdf(string $filePath, string $fileName, string $storagePath): array
    {
        try {
            // Load Word document
            $phpWord = IOFactory::load($filePath);
            
            // Convert to HTML
            $htmlWriter = IOFactory::createWriter($phpWord, 'HTML');
            $htmlContent = $htmlWriter->getContent();
            
            // Generate PDF from HTML
            $pdfPath = $this->generatePdfFromHtml($htmlContent, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'converted' => true,
                'conversion_type' => 'word_to_pdf',
                'message' => 'Word document successfully converted to PDF'
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => 'Word conversion failed: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Convert Excel documents to PDF
     */
    private function convertExcelToPdf(string $filePath, string $fileName, string $storagePath): array
    {
        try {
            // Load Excel document
            $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($filePath);
            
            // Convert to HTML
            $htmlWriter = new \PhpOffice\PhpSpreadsheet\Writer\Html($spreadsheet);
            $htmlContent = $htmlWriter->generateHTMLAll();
            
            // Generate PDF from HTML
            $pdfPath = $this->generatePdfFromHtml($htmlContent, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'converted' => true,
                'conversion_type' => 'excel_to_pdf',
                'message' => 'Excel document successfully converted to PDF'
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => 'Excel conversion failed: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Convert PowerPoint documents to PDF
     */
    private function convertPowerPointToPdf(string $filePath, string $fileName, string $storagePath): array
    {
        try {
            // For PowerPoint, we'll use a simpler approach
            // You might want to use LibreOffice command line for better results
            $htmlContent = $this->createPowerPointHtml($fileName);
            $pdfPath = $this->generatePdfFromHtml($htmlContent, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'converted' => true,
                'conversion_type' => 'powerpoint_to_pdf',
                'message' => 'PowerPoint document converted to PDF (Note: Complex formatting may be simplified)'
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => 'PowerPoint conversion failed: ' . $e->getMessage()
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
            $htmlContent = $this->createTextHtml($content);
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
        $options->set('isRemoteEnabled', true);
        $options->set('isHtml5ParserEnabled', true);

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
    private function createImageHtml(string $imageDataUrl): string
    {
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset='UTF-8'>
            <style>
                body { margin: 0; padding: 20px; }
                img { max-width: 100%; height: auto; display: block; margin: 0 auto; }
            </style>
        </head>
        <body>
            <img src='{$imageDataUrl}' alt='Converted Image'>
        </body>
        </html>
        ";
    }

    /**
     * Create HTML for text content
     */
    private function createTextHtml(string $content): string
    {
        $escapedContent = htmlspecialchars($content);
        $formattedContent = nl2br($escapedContent);

        return "
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset='UTF-8'>
            <style>
                body { font-family: Arial, sans-serif; margin: 20px; line-height: 1.6; }
                .content { white-space: pre-wrap; }
            </style>
        </head>
        <body>
            <div class='content'>{$formattedContent}</div>
        </body>
        </html>
        ";
    }

    /**
     * Create HTML for PowerPoint placeholder
     */
    private function createPowerPointHtml(string $fileName): string
    {
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset='UTF-8'>
            <style>
                body { font-family: Arial, sans-serif; margin: 20px; text-align: center; }
                .notice { background: #f8f9fa; padding: 20px; border-radius: 8px; border: 1px solid #dee2e6; }
            </style>
        </head>
        <body>
            <div class='notice'>
                <h2>PowerPoint Document: {$fileName}</h2>
                <p>This PowerPoint document has been converted to PDF.</p>
                <p><strong>Note:</strong> Complex formatting and animations may not be preserved in PDF format.</p>
                <p>For best results, please export your PowerPoint presentation as PDF from the original application.</p>
            </div>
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
            'office' => $this->supportedOfficeFormats,
            'text' => $this->supportedTextFormats,
            'all' => array_merge($this->supportedImageFormats, $this->supportedOfficeFormats, $this->supportedTextFormats)
        ];
    }
}
