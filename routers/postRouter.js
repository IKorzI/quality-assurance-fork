const express = require('express')
const postController = require('../controllers/postController')
const { identifier } = require('../middleware/identification')
const router = express.Router()

router.post('/create-post', identifier, postController.createPost)
router.patch('/edit-post', identifier, postController.editPost)

module.exports = router;