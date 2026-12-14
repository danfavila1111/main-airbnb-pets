// Cookie del refresh token: httpOnly (JavaScript no la lee) y solo se envía a /api/auth
const REFRESH_COOKIE = 'refresh_token'

const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/api/auth'
}

const setRefreshCookie = (res, { refreshToken, refreshExpiresAt }) =>
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions, expires: refreshExpiresAt })

const clearRefreshCookie = (res) => res.clearCookie(REFRESH_COOKIE, cookieOptions)

const readRefreshCookie = (req) => req.cookies?.[REFRESH_COOKIE]

module.exports = { setRefreshCookie, clearRefreshCookie, readRefreshCookie }
