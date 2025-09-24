const express = require("express")
const authController = require('../controllers/authController')
const { identifier } = require("../middleware/identification")
const router = express.Router()

router.post('/signup', authController.signup)
router.post('/signin', authController.signin)
router.post('/signout', identifier, authController.signout)

router.patch('/send-verification-code', identifier, authController.sendVerificationCode)
router.patch('/verifyUser', identifier, authController.verifyUser)
router.patch('/send-password-code', authController.sendForgottenPasswordCode)
router.patch('/verify-password-code', authController.verifyForgottenPasswordCode)
router.patch('/changePassword', identifier, authController.changePassword)
module.exports = router