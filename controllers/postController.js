const { postSchema, postEditSchema } = require('../middleware/validator')
const Post = require('../models/postsModel')
const User = require("../models/usersModel")

exports.createPost = async (req, res) =>  {
    const {title, description} = req.body

    try{
        const {error, value} = postSchema.validate({title, description})
        const {userId, verified} = req.user

        if(!verified){
            return res.status(401).json({success:false, message: "User is not verified"})
        }

        if(error){
            return res.status(401).json({success:false, message: error.details[0].message})
        }

        const existingUser = await User.findOne({_id: userId})

        if(!existingUser){
            return res.status(409).json({success:false, message: 'User doesn`t exists'})            
        }

        const newPost = new Post({
            title: value.title,
            description: value.description,
            userId: userId,
        });
        
        await newPost.save()

        return res.status(200).json({success:true, message: 'Post has been uploaded'})              


    }catch(error){
        console.log(error)
    }
}

exports.editPost = async (req,res) => {
    try{
        const {postId, title, description} = req.body
        const {userId} = req.user
        const {error, value} = postEditSchema.validate({postId, title, description})

        if(error){
            return res.status(401).json({success:false, message: error.details[0].message})
        }

        if(!title || !description){
            return res.status(409).json({success:false, message: 'No changes were submited'})            
        }

        const existingPost = await Post.findOne({_id: postId})

        if(!existingPost){
            return res.status(409).json({success:false, message: 'Such post doesn`t exists'})            
        }

        if(existingPost.userId != userId){
            return res.status(409).json({success:false, message: 'You cant edit this post'})            
        }

        existingPost.title = title ?? existingPost.title
        existingPost.description = description ?? existingPost.description
        await existingPost.save()

        return res.status(200).json({success:true, message: 'Post has been updated'})              

    }catch(error){
        console.log(error)
    }
}