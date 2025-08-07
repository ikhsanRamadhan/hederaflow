import { z } from "zod";

// Zod schema for Hedera address
export const hederaAddressSchema = z.string().regex(/^0\.0\.\d+(-[a-zA-Z0-9]{5})?$/, {
    message: "Invalid Hedera address format. Expected format: 0.0.12345 or 0.0.12345-abcde",
});
