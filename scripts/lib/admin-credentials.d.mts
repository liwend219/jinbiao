import type { DatabaseSync } from 'node:sqlite'
export function validatePassword(password: unknown): asserts password is string
export function hashPassword(password: string): Promise<string>
export function verifyPassword(password: unknown, encoded: string): Promise<boolean>
export function credentialSchema(connection: DatabaseSync): void
export interface Credential { id: string; username: string; password_hash: string; role: 'super_admin' | 'admin'; created_at: string }
export function readCredential(connection: DatabaseSync, id?: string): Credential | undefined
export function writeUserPassword(connection: DatabaseSync, id: string, hash: string, action: string): void
export function writeCredential(connection: DatabaseSync, username: string, hash: string, action: string): void
