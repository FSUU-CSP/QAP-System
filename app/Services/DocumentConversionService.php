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
use PhpOffice\PhpSpreadsheet\IOFactory as XlsxIOFactory;
use PhpOffice\PhpSpreadsheet\Writer\Html as XlsxHtmlWriter;
use PhpOffice\PhpWord\IOFactory as WordIOFactory;

class DocumentConversionService
{
    private $supportedImageFormats = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
    private $supportedOfficeFormats = ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt'];
    private $supportedTextFormats = ['txt', 'rtf'];

    
    public function convertToPdf(UploadedFile $file, string $storagePath = 'documents'): array
    {
        try {
            $originalName = $file->getClientOriginalName();
            $extension = strtolower($file->getClientOriginalExtension());
            $fileName = pathinfo($originalName, PATHINFO_FILENAME);
            
            Log::info("Converting file to PDF: {$originalName} (Extension: {$extension})");

         
            if ($extension === 'pdf') {
                return [
                    'success' => true,
                    'file_path' => $file->store($storagePath),
                    'original_name' => $originalName,
                    'converted' => false,
                    'message' => 'File is already in PDF format'
                ];
            }

           
            $conversionMethod = $this->getConversionMethod($extension);
            
            if (!$conversionMethod) {
                return [
                    'success' => false,
                    'error' => "Unsupported file format: {$extension}",
                    'supported_formats' => array_merge($this->supportedImageFormats, $this->supportedOfficeFormats, $this->supportedTextFormats)
                ];
            }

            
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


    
    private function convertImageToPdf(UploadedFile $file, string $fileName, string $storagePath): array
    {
        try {
            $tempPath = $file->getRealPath();
            
            $hasIntervention = class_exists('Intervention\\Image\\Facades\\Image') || class_exists('Intervention\\Image\\ImageManagerStatic');

            if ($hasIntervention) {
                try {
                    $image = \Intervention\Image\Facades\Image::make($tempPath);
            
                    // Downscale very large images to reduce Dompdf memory usage
                    if ($image->width() > 1600 || $image->height() > 1600) {
                        $image->resize(1600, 1600, function ($constraint) {
                    $constraint->aspectRatio();
                    $constraint->upsize();
                });
            }

                    // Re-encode to JPEG (quality ~82) to reduce size even for PNG inputs
                    $jpegBytes = (string) $image->encode('jpg', 82);
                    $dataUrl = 'data:image/jpeg;base64,' . base64_encode($jpegBytes);
                    $html = $this->createImageHtml($dataUrl);
            $pdfPath = $this->generatePdfFromHtml($html, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'original_name' => $file->getClientOriginalName(),
                'converted' => true,
                        'conversion_type' => 'image_to_pdf_intervention',
                'message' => 'Image successfully converted to PDF'
                    ];
                } catch (\Throwable $t) {
                    // fall through to raw base64 fallback
                }
            }

            // Fallbacks when Intervention Image is not available
            // Try using GD to downscale and re-encode to JPEG
            if (function_exists('imagecreatefromstring') && function_exists('imagejpeg')) {
                $bytes = @file_get_contents($tempPath);
                if ($bytes === false) {
                    return [
                        'success' => false,
                        'error' => 'Unable to read uploaded image bytes'
                    ];
                }
                $src = @imagecreatefromstring($bytes);
                if ($src !== false) {
                    $w = imagesx($src);
                    $h = imagesy($src);
                    $max = 1600;
                    $scale = 1.0;
                    if ($w > $max || $h > $max) {
                        $scale = min($max / max(1, $w), $max / max(1, $h));
                    }
                    $dstW = max(1, (int) floor($w * $scale));
                    $dstH = max(1, (int) floor($h * $scale));
                    $dst = imagecreatetruecolor($dstW, $dstH);
                    // Fill white background for PNGs with transparency
                    $white = imagecolorallocate($dst, 255, 255, 255);
                    imagefilledrectangle($dst, 0, 0, $dstW, $dstH, $white);
                    imagecopyresampled($dst, $src, 0, 0, 0, 0, $dstW, $dstH, $w, $h);
                    ob_start();
                    // JPEG quality ~82
                    imagejpeg($dst, null, 82);
                    $jpegBytes = ob_get_clean();
                    imagedestroy($dst);
                    imagedestroy($src);
                    if ($jpegBytes !== false) {
                        $dataUrl = 'data:image/jpeg;base64,' . base64_encode($jpegBytes);
                        $html = $this->createImageHtml($dataUrl);
                        $pdfPath = $this->generatePdfFromHtml($html, $fileName, $storagePath);
                        return [
                            'success' => true,
                            'file_path' => $pdfPath,
                            'original_name' => $file->getClientOriginalName(),
                            'converted' => true,
                            'conversion_type' => 'image_to_pdf_gd_fallback',
                            'message' => 'Image converted to PDF (GD fallback)'
                        ];
                    }
                }
                // If GD fails, continue to raw embed as last resort
            }

            // Last resort: embed original bytes as data URI (no downscale). May be memory heavy.
            $bytes = @file_get_contents($tempPath);
            if ($bytes === false) {
                return [
                    'success' => false,
                    'error' => 'Unable to read uploaded image bytes'
                ];
            }
            $mime = @mime_content_type($tempPath) ?: 'image/*';
            $dataUrl = 'data:' . $mime . ';base64,' . base64_encode($bytes);

            $html = $this->createImageHtml($dataUrl);
            $pdfPath = $this->generatePdfFromHtml($html, $fileName, $storagePath);

            return [
                'success' => true,
                'file_path' => $pdfPath,
                'original_name' => $file->getClientOriginalName(),
                'converted' => true,
                'conversion_type' => 'image_to_pdf_raw_fallback',
                'message' => 'Image converted to PDF without Intervention Image (no resize applied)'
            ];

        } catch (\Exception $e) {
            return [
                'success' => false,
                'error' => 'Image conversion failed: ' . $e->getMessage()
            ];
        }
    }

    
    private function convertOfficeToPdf(UploadedFile $file, string $fileName, string $storagePath): array
    {
        try {
            $extension = strtolower($file->getClientOriginalExtension());
            $tempPath = $file->getRealPath();

          
            if (in_array($extension, ['docx', 'doc'])) {
                return $this->convertWordToPdf($tempPath, $fileName, $storagePath);
            }

            
            if (in_array($extension, ['xlsx', 'xls'])) {
                return $this->convertExcelToPdf($tempPath, $fileName, $storagePath);
            }

           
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
     * Convert Word documents to PDF via LibreOffice
     */
    private function convertWordToPdf(string $tempPath, string $fileName, string $storagePath): array
    {
        // Try LibreOffice first
        $lo = $this->convertOfficeUsingLibreOffice($tempPath, $fileName, $storagePath, 'word_to_pdf');
        if (is_array($lo) && ($lo['success'] ?? false) === true) {
            return $lo;
        }

        // Fallback: PhpWord -> HTML -> Dompdf
        try {
            $phpWord = WordIOFactory::load($tempPath);
            ob_start();
            $writer = WordIOFactory::createWriter($phpWord, 'HTML');
            $writer->save('php://output');
            $html = ob_get_clean();
            // Basic stylesheet for better readability
            $htmlWrapped = '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
                body{font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4;margin:12px}
                h1,h2,h3{margin:0 0 8px 0}
                p{margin:0 0 6px 0}
                table{border-collapse:collapse;width:100%;margin:8px 0}
                td,th{border:1px solid #ccc;padding:4px}
            </style></head><body>' . $html . '</body></html>';

            $pdfPath = $this->generatePdfFromHtml($htmlWrapped, $fileName, $storagePath);
            return [
                'success' => true,
                'file_path' => $pdfPath,
                'converted' => true,
                'conversion_type' => 'word_to_pdf_fallback',
                'message' => 'Word converted via HTML fallback'
            ];
        } catch (\Throwable $t) {
            return [
                'success' => false,
                'error' => 'Word HTML fallback failed: ' . $t->getMessage()
            ];
        }
    }

    /**
     * Convert Excel workbooks to PDF via LibreOffice
     */
    private function convertExcelToPdf(string $tempPath, string $fileName, string $storagePath): array
    {
        $lo = $this->convertOfficeUsingLibreOffice($tempPath, $fileName, $storagePath, 'excel_to_pdf');
        if (is_array($lo) && ($lo['success'] ?? false) === true) {
            return $lo;
        }

        // Fallback: PhpSpreadsheet -> HTML -> Dompdf (basic layout, no formulas/charts rendering parity)
        try {
            $spreadsheet = XlsxIOFactory::load($tempPath);
            $sheetCount = $spreadsheet->getSheetCount();

            $html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'
                . 'table{border-collapse:collapse;width:100%}'
                . 'td,th{border:1px solid #ccc;padding:4px;font-size:12px}'
                . '.sheet-title{font-weight:bold;margin:10px 0}'
                . '</style></head><body>';

            for ($i = 0; $i < $sheetCount; $i++) {
                $spreadsheet->setActiveSheetIndex($i);
                $active = $spreadsheet->getActiveSheet();
                $writer = new XlsxHtmlWriter($spreadsheet);
                ob_start();
                $writer->save('php://output');
                $sheetHtml = ob_get_clean();
                $html .= '<div class="sheet-title">' . htmlspecialchars($active->getTitle() ?? ('Sheet '.($i+1))) . '</div>';
                $html .= $sheetHtml;
                if ($i < $sheetCount - 1) {
                    $html .= '<div style="page-break-after: always;"></div>';
                }
            }

            $html .= '</body></html>';

            $pdfPath = $this->generatePdfFromHtml($html, $fileName, $storagePath);
            return [
                'success' => true,
                'file_path' => $pdfPath,
                'converted' => true,
                'conversion_type' => 'excel_to_pdf_fallback',
                'message' => 'Excel converted via HTML fallback'
            ];
        } catch (\Throwable $t) {
            return [
                'success' => false,
                'error' => 'Excel HTML fallback failed: ' . $t->getMessage()
            ];
        }
    }

    /**
     * Convert PowerPoint presentations to PDF via LibreOffice
     */
    private function convertPowerPointToPdf(string $tempPath, string $fileName, string $storagePath): array
    {
        return $this->convertOfficeUsingLibreOffice($tempPath, $fileName, $storagePath, 'powerpoint_to_pdf');
    }

    /**
     * Generic LibreOffice conversion helper.
     * Requires LibreOffice (soffice) available on PATH.
     */
    private function convertOfficeUsingLibreOffice(string $tempPath, string $fileName, string $storagePath, string $label): array
    {
        try {
            if (!function_exists('exec')) {
                return [
                    'success' => false,
                    'error' => 'Server does not allow command execution (exec disabled)'
                ];
            }

            $ext = strtolower(pathinfo($tempPath, PATHINFO_EXTENSION));

            // Copy the input to a stable temp file with the same extension
            $tmpDir = sys_get_temp_dir();
            $inputCopy = $tmpDir . DIRECTORY_SEPARATOR . ('office_' . uniqid('', true) . '.' . $ext);
            if (!@copy($tempPath, $inputCopy)) {
                return [
                    'success' => false,
                    'error' => 'Failed to create temporary copy for conversion'
                ];
            }

            $outDir = $tmpDir;
            $cmd = 'soffice --headless --convert-to pdf --outdir ' . escapeshellarg($outDir) . ' ' . escapeshellarg($inputCopy) . ' 2>&1';
            $output = [];
            $exitCode = 0;
            @exec($cmd, $output, $exitCode);

            $expectedPdf = $outDir . DIRECTORY_SEPARATOR . pathinfo($inputCopy, PATHINFO_FILENAME) . '.pdf';
            if ($exitCode !== 0 || !is_file($expectedPdf)) {
                $msg = 'LibreOffice conversion failed';
                if (!empty($output)) {
                    $msg .= ': ' . implode('; ', $output);
                }
                @unlink($inputCopy);
                return [
                    'success' => false,
                    'error' => $msg
                ];
            }

            $pdfFileName = $fileName . '_converted_' . time() . '.pdf';
            $storagePdfPath = rtrim($storagePath, '/'). '/' . $pdfFileName;
            $pdfBytes = @file_get_contents($expectedPdf);
            if ($pdfBytes === false) {
                @unlink($expectedPdf);
                @unlink($inputCopy);
                return [
                    'success' => false,
                    'error' => 'Failed to read converted PDF bytes'
                ];
            }

            Storage::put($storagePdfPath, $pdfBytes);

            // Cleanup
            @unlink($expectedPdf);
            @unlink($inputCopy);

            return [
                'success' => true,
                'file_path' => $storagePdfPath,
                'converted' => true,
                'conversion_type' => $label,
                'message' => 'Office document successfully converted to PDF'
            ];
        } catch (\Throwable $t) {
            return [
                'success' => false,
                'error' => 'Office conversion exception: ' . $t->getMessage()
            ];
        }
    }



    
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

    
    private function generatePdfFromHtml(string $htmlContent, string $fileName, string $storagePath): string
    {
      
        $options = new Options();
        $options->set('defaultFont', 'Arial');
        $options->set('isRemoteEnabled', true);
        $options->set('isHtml5ParserEnabled', true);

        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($htmlContent);
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        $pdfFileName = $fileName . '_converted_' . time() . '.pdf';
        $pdfPath = $storagePath . '/' . $pdfFileName;

        Storage::put($pdfPath, $dompdf->output());

        return $pdfPath;
    }

    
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
