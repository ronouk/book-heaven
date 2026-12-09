import { Router } from 'express'
import { publicUser, requireAuth } from '../auth.js'
import { firebaseConfigured } from '../config.js'
import { prisma } from '../db.js'
import { toCappedInt } from '../validate.js'

export const authRouter = Router()

// Sign-in itself happens client-side with Firebase Auth; the API only
// verifies the resulting ID token (see src/auth.js) and exposes the profile.
authRouter.get('/me', (req, res) => {
  res.json({ user: publicUser(req.user), firebaseConfigured })
})

authRouter.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const data = {}
    if (req.body?.dailyMinutes !== undefined) {
      data.dailyMinutes = toCappedInt(req.body.dailyMinutes, 1, 1440, req.user.dailyMinutes)
    }
    if (req.body?.yearlyBooks !== undefined) {
      data.yearlyBooks = toCappedInt(req.body.yearlyBooks, 1, 1000, req.user.yearlyBooks)
    }
    const user = Object.keys(data).length > 0
      ? await prisma.user.update({ where: { id: req.user.id }, data })
      : req.user
    res.json({ user: publicUser(user) })
  } catch (err) {
    next(err)
  }
})
