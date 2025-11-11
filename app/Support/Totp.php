<?php

namespace App\Support;

class Totp
{
    public static function generateSecret(int $length = 32): string
    {
        $random = random_bytes($length);
        return self::base32Encode($random);
    }

    public static function getOtpauthUrl(string $issuer, string $label, string $secret, int $digits = 6, int $period = 30): string
    {
        $issuerEnc = rawurlencode($issuer);
        $labelEnc = rawurlencode($label);
        return "otpauth://totp/{$issuerEnc}:{$labelEnc}?secret={$secret}&issuer={$issuerEnc}&digits={$digits}&period={$period}";
    }

    public static function verifyCode(string $secret, string $code, int $window = 1, int $digits = 6, int $period = 30): bool
    {
        $code = preg_replace('/\D/', '', $code ?? '');
        if ($code === '' || !ctype_digit($code)) {
            return false;
        }

        $binarySecret = self::base32Decode($secret);
        $timeSlice = (int) floor(time() / $period);

        for ($i = -$window; $i <= $window; $i++) {
            $calc = self::calculateCode($binarySecret, $timeSlice + $i, $digits);
            if (hash_equals($calc, str_pad($code, $digits, '0', STR_PAD_LEFT))) {
                return true;
            }
        }
        return false;
    }

    private static function calculateCode(string $binarySecret, int $timeSlice, int $digits = 6): string
    {
        $time = pack('N*', 0) . pack('N*', $timeSlice);
        $hash = hash_hmac('sha1', $time, $binarySecret, true);
        $offset = ord(substr($hash, -1)) & 0x0F;
        $truncatedHash = substr($hash, $offset, 4);
        $value = unpack('N', $truncatedHash)[1] & 0x7FFFFFFF;
        $modulo = 10 ** $digits;
        return str_pad((string) ($value % $modulo), $digits, '0', STR_PAD_LEFT);
    }

    private static function base32Encode(string $data): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $binaryString = '';
        foreach (str_split($data) as $char) {
            $binaryString .= str_pad(decbin(ord($char)), 8, '0', STR_PAD_LEFT);
        }
        $fiveBitGroups = str_split($binaryString, 5);
        $base32 = '';
        foreach ($fiveBitGroups as $bits) {
            if (strlen($bits) < 5) {
                $bits = str_pad($bits, 5, '0', STR_PAD_RIGHT);
            }
            $base32 .= $alphabet[bindec($bits)];
        }
        // No padding to keep it simple
        return $base32;
    }

    private static function base32Decode(string $base32): string
    {
        $base32 = strtoupper($base32);
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $binaryString = '';
        $base32 = preg_replace('/[^A-Z2-7]/', '', $base32);
        foreach (str_split($base32) as $char) {
            $val = strpos($alphabet, $char);
            if ($val === false) continue;
            $binaryString .= str_pad(decbin($val), 5, '0', STR_PAD_LEFT);
        }
        $bytes = str_split($binaryString, 8);
        $decoded = '';
        foreach ($bytes as $byte) {
            if (strlen($byte) < 8) continue;
            $decoded .= chr(bindec($byte));
        }
        return $decoded;
    }
}


