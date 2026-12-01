import { z } from 'zod'

const emailSchema = z.string().email()

export const isValidEmail = (value) => emailSchema.safeParse(String(value ?? '').trim()).success
