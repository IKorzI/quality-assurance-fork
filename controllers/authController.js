const jwt = require('jsonwebtoken')
const { signupSchema, signinSchema, verificationSchema, passwordUpdateSchema, forgotPasswordSchema } = require("../middleware/validator")
const { doHash, doHashValidation, hmacProcess } = require("../utils/hashing")
const User = require("../models/usersModel")
const transport = require('../middleware/sendMail')

exports.signup = async (req,res) => {
    const {email,password} = req.body
    try{
        const {error, value} = signupSchema.validate({email, password})

        if(error){
            return res.status(401).json({success:false, message: error.details[0].message})
        }

        const existingUser = await User.findOne({email})

        if(existingUser){
            return res.status(409).json({success:true, message: 'User already exists'})
        }

        const hashedPassword = await doHash(password, 12)

        const newUser = new User({
            email: email,
            password: hashedPassword,
        })

        const result = await newUser.save()
        result.password = undefined
        res.status(201).json({result:true, message: 'Your account has been created', result})

    } catch(error){
        console.log(error)
    }
}

exports.signin = async(req,res)=>{
    const {email,password} = req.body
    try{
        const {error,value} = signinSchema.validate({email,password})

        if(error){
            return res.status(401).json({success:false, message: error.details[0].message})
        }

        const existingUser = await User.findOne({email}).select('+password')
        if(!existingUser){
            return res.status(409).json({success:true, message: 'User doesn`t exists'})            
        }

        const result = await doHashValidation(password,existingUser.password)
        if(!result){
            return res.status(409).json({success:true, message: 'Wrong password'})            
        }

        const token = jwt.sign({
            userId: existingUser._id,
            email: existingUser.email,
            verified: existingUser.verified
        },process.env.TOKEN_SECRET,{expiresIn: '8h'})

        res.cookie('Authorization','Bearer '+token, {
            expires: new Date(Date.now() + 8 * 3600000),
            httpOnly: process.env.NODE_ENV === 'production',
            secure: process.env.NODE_ENV === 'production'
        }).json({
            success: true,
            token,
            message: "logged in successfully"
        })
    } catch(error){
        console.log(error)
    }
}

exports.signout = async(req,res)=>{
    res.clearCookie('Authorization').status(200).json({success: true, message: 'Signout successful'})
}

exports.sendVerificationCode = async(req,res)=>{
    const {email} = req.body
    try{

        const existingUser = await User.findOne({email})

        if(!existingUser){
            return res.status(409).json({success:true, message: 'User doesn`t exists'})            
        }

        if(existingUser.verified){
            return res.status(400).json({success:true, message: 'User is already verified'})            
        }

        const codeValue = Math.floor(Math.random() * 1000000).toString()

        let info = await transport.sendMail({
            from: process.env.NODE_CODE_SENDING_EMAIL_ADDRESS,
            to: existingUser.email,
            subject:"verification code",
            html: '<h1>'+codeValue+'</h1>'
        })

        if(info.accepted[0] === existingUser.email){
            const hashedCodeValue = hmacProcess(codeValue, process.env.HMAC_VERIFICATION_CODE_SECRET)
            existingUser.verificationCode = hashedCodeValue
            existingUser.verificationCodeValidation = Date.now()
            await existingUser.save()
            return res.status(200).json({success: true, message: 'Code sent!'})
        }

        return res.status(400).json({success: false, message: 'Code sent failed!'})

    } catch (error){
        console.log(error)
    }
}

exports.verifyUser = async (req,res) => {
    const {email,code} = req.body
    try {
        const {error, value} = verificationSchema.validate({email,code})

        if(error){
            return res.status(401).json({success:false, message: error.details[0].message})
        }

        const existingUser = await User.findOne({email}).select('+verificationCode +verificationCodeValidation +verified')

        if(!existingUser){
            return res.status(409).json({success:true, message: 'User doesn`t exists'})            
        }

        if(existingUser.verified){
            return res.status(400).json({success: true, message: 'User has been verified earlier!'})
        }

        if(!existingUser.verificationCode || !existingUser.verificationCodeValidation){
            return res.status(400).json({success:false, message: 'Something is wrong with the code'})
        }

        if(Date.now()-existingUser.verificationCodeValidation > 5*60*1000){
            return res.status(400).json({success:false, message: 'The code has expired'})
        }

        const verificationCode = hmacProcess(code, process.env.HMAC_VERIFICATION_CODE_SECRET)
        const verificationHash = existingUser.verificationCode

        if (verificationCode === verificationHash){
            existingUser.verified = true
            existingUser.verificationCode = undefined
            existingUser.verificationCodeValidation = undefined
            await existingUser.save()
            return res.status(200).json({success: true, message: 'User verified!'})
        }

        return res.status(400).json({success: false, message: 'Unexpected error'})

    } catch(error){
        console.log(error)
    }
}

exports.changePassword = async (req, res) => {
    const {userId, verified} = req.user
    const {newPassword, oldPassword} = req.body
    try{
        const {error, value} = passwordUpdateSchema.validate({newPassword, oldPassword})

        if(error){
            return res.status(401).json({success:false, message: error.details[0].message})
        }

        if(!verified){
            return res.status(401).json({success:false, message: "User is not verified"})
        }

        const existingUser = await User.findOne({_id: userId}).select('+password')

        if(!existingUser){
            return res.status(409).json({success:false, message: 'User doesn`t exists', q: userId})            
        }

        const result = await doHashValidation(oldPassword, existingUser.password)

        if(!result){
            return res.status(401).json({success:false, message: 'Invalid credentials'})            
        }

        const hashedPassword = await doHash(newPassword, 12)
        existingUser.password = hashedPassword
        await existingUser.save()

        return res.status(200).json({success:true, message: 'Password has been updated'})              

    }catch(error){
        console.log(error)
    }
}

exports.sendForgottenPasswordCode = async(req,res)=>{
    const {email} = req.body
    try{

        const existingUser = await User.findOne({email})

        if(!existingUser){
            return res.status(409).json({success:true, message: 'User doesn`t exists'})            
        }

        // if(existingUser.verified){
        //     return res.status(400).json({success:true, message: 'User is already verified'})            
        // }

        const codeValue = Math.floor(Math.random() * 1000000).toString()

        let info = await transport.sendMail({
            from: process.env.NODE_CODE_SENDING_EMAIL_ADDRESS,
            to: existingUser.email,
            subject:"forgot password code",
            html: '<h1>'+codeValue+'</h1>'
        })

        if(info.accepted[0] === existingUser.email){
            const hashedCodeValue = hmacProcess(codeValue, process.env.HMAC_VERIFICATION_CODE_SECRET)
            existingUser.forgotPasswordCode = hashedCodeValue
            existingUser.forgotPasswordCodeValidation = Date.now()
            await existingUser.save()
            return res.status(200).json({success: true, message: 'Code sent!'})
        }

        return res.status(400).json({success: false, message: 'Code sent failed!'})

    } catch (error){
        console.log(error)
    }
}

exports.verifyForgottenPasswordCode = async (req,res) => {
    const {email,password,code} = req.body
    try {
        const {error, value} = forgotPasswordSchema.validate({email,password,code})

        if(error){
            return res.status(401).json({success:false, message: error.details[0].message})
        }

        const existingUser = await User.findOne({email}).select('+forgotPasswordCode +forgotPasswordCodeValidation')

        if(!existingUser){
            return res.status(409).json({success:true, message: 'User doesn`t exists'})            
        }

        // if(existingUser.verified){
        //     return res.status(400).json({success: true, message: 'User has been verified earlier!'})
        // }

        if(!existingUser.forgotPasswordCode || !existingUser.forgotPasswordCodeValidation){
            return res.status(400).json({success:false, message: 'Something is wrong with the code'})
        }

        if(Date.now()-existingUser.forgotPasswordCodeValidation > 5*60*1000){
            return res.status(400).json({success:false, message: 'The code has expired'})
        }

        const forgotPasswordCode = hmacProcess(code, process.env.HMAC_VERIFICATION_CODE_SECRET)
        const forgotPasswordHash = existingUser.forgotPasswordCode

        if (forgotPasswordCode === forgotPasswordHash){
            //existingUser.verified = true
            passwordHash = await doHash(password, 12)
            existingUser.password = passwordHash
            existingUser.forgotPasswordCode = undefined
            existingUser.forgotPasswordCodeValidation = undefined
            await existingUser.save()
            return res.status(200).json({success: true, message: 'User password updated!'})
        }

        return res.status(400).json({success: false, message: 'Unexpected error'})

    } catch(error){
        console.log(error)
    }
}