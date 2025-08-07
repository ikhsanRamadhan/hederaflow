import { z } from 'zod';

// Used to create user
export const userSchema = z.object({
    wallet: z.string(),
});
