import CryptoJS from 'crypto-js';

const SECRET_KEY = import.meta.env.VITE_APP_ENCRYPTION_KEY || 'default-secret-key-please-change';

// In-memory LRU-style cache so switching pages doesn't re-run expensive
// CryptoJS OpenSSL EVP_BytesToKey + AES decryption hundreds of times on mobile CPUs.
const DECRYPT_CACHE_MAX = 4000;
const decryptCache = new Map();

export const encryptData = (data) => {
    if (!data) return '';
    try {
        return CryptoJS.AES.encrypt(JSON.stringify(data), SECRET_KEY).toString();
    } catch (error) {
        console.error("Encryption Error:", error);
        return data;
    }
};

export const decryptData = (ciphertext) => {
    if (!ciphertext || typeof ciphertext !== 'string') return ciphertext || '';

    // Fast path: CryptoJS passphrase-based AES ciphertexts always use OpenSSL Salted__ prefix ("U2FsdGVkX1")
    if (!ciphertext.startsWith('U2FsdGVkX1')) {
        return ciphertext;
    }

    if (decryptCache.has(ciphertext)) {
        return decryptCache.get(ciphertext);
    }

    let result = ciphertext;
    try {
        const bytes = CryptoJS.AES.decrypt(ciphertext, SECRET_KEY);
        const utf8String = bytes.toString(CryptoJS.enc.Utf8);

        // If decryption results in an empty string, it's likely not encrypted
        // or encrypted with a different key.
        if (utf8String) {
            try {
                result = JSON.parse(utf8String);
            } catch {
                // If it's not valid JSON, return the raw UTF-8 string.
                result = utf8String;
            }
        }
    } catch {
        // Silently return original if it's not a valid AES string format
        result = ciphertext;
    }

    if (decryptCache.size >= DECRYPT_CACHE_MAX) {
        decryptCache.clear();
    }
    decryptCache.set(ciphertext, result);
    return result;
};
