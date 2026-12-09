import { createPublicKey } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { config, firebaseConfigured } from './config.js'
import { prisma } from './db.js'

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'

let certCache = { keys: {}, expiresAt: 0 }

async function fetchCerts() {
  const response = await fetch(CERTS_URL)
  if (!response.ok) throw new Error(`Failed to fetch Firebase certificates: ${response.status}`)
  const keys = await response.json()
  const cacheControl = response.headers.get('cache-control') ?? ''
  const maxAge = Number.parseInt(cacheControl.match(/max-age=(\d+)/)?.[1] ?? '3600', 10)
  certCache = { keys, expiresAt: Date.now() + Math.max(60, maxAge - 60) * 1000 }
  return keys
}

async function getCertificate(kid) {
  if (certCache.expiresAt <= Date.now()) await fetchCerts()
  if (!certCache.keys[kid]) {
    // Unknown kid usually means rotated certs: refetch once before giving up.
    certCache = { keys: {}, expiresAt: 0 }
    await fetchCerts()
  }
  return certCache.keys[kid] ?? null
}

/**
 * Verifies a Firebase ID token against Google's public certificates.
 * No service-account key is needed for verification-only use.
 */
async function verifyFirebaseToken(token) {
  const decoded = jwt.decode(token, { complete: true })
  const kid = decoded?.header?.kid
  if (!kid) throw new Error('Firebase token has no kid header')
  const certificate = await getCertificate(kid)
  if (!certificate) throw new Error('Unknown Firebase certificate kid')
  return jwt.verify(token, createPublicKey(certificate), {
    algorithms: ['RS256'],
    audience: config.firebaseProjectId,
    issuer: `https://securetoken.google.com/${config.firebaseProjectId}`,
  })
}

export function publicUser(user) {
  if (!user) return null
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    preferences: { dailyMinutes: user.dailyMinutes, yearlyBooks: user.yearlyBooks },
  }
}

/** Upserts the DB user from a verified Firebase token; never rejects the request. */
export async function optionalAuth(req, _res, next) {
  try {
    req.user = null
    if (!firebaseConfigured) return next()
    const header = req.get?.('authorization') ?? req.headers.authorization
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) return next()
    const claims = await verifyFirebaseToken(token)
    const profile = {
      email: claims.email ?? null,
      name: claims.name ?? null,
      avatarUrl: claims.picture ?? null,
    }
    req.user = await prisma.user.upsert({
      where: { firebaseUid: claims.sub },
      create: { firebaseUid: claims.sub, ...profile },
      update: profile,
    })
  } catch {
    req.user = null
  }
  next()
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Sign-in required' })
  next()
}
