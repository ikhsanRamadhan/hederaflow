/* eslint-disable @typescript-eslint/no-unused-vars */
import CryptoJS from "crypto-js";

const SECRET_KEY = process.env.NEXT_PUBLIC_PROJECT_ID as string;

export function encryptId(plainText: string): string {
    return CryptoJS.AES.encrypt(plainText, SECRET_KEY).toString();
};

export function decryptId(encrypted: string): string {
    try {
        const bytes = CryptoJS.AES.decrypt(encrypted, SECRET_KEY);
        return bytes.toString(CryptoJS.enc.Utf8);
    } catch (err) {
        return "";
    }
};
