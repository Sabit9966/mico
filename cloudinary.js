const cloudinary = require('cloudinary').v2;
const streamifier = require('streamifier');

// Configuration will be picked up from CLOUDINARY_URL if provided, 
// or manually configured here.
cloudinary.config({
    cloud_name: 'dxwc5031z',
    api_key: '451573316515437',
    api_secret: 'bNbFBAwiGkH324qxBI4HH6g4LHg'
});

const uploadFromBuffer = (buffer, folder = 'whatsapp_media') => {
    return new Promise((resolve, reject) => {
        let stream = cloudinary.uploader.upload_stream(
            { folder: folder },
            (error, result) => {
                if (result) {
                    resolve(result);
                } else {
                    reject(error);
                }
            }
        );
        streamifier.createReadStream(buffer).pipe(stream);
    });
};

module.exports = {
    cloudinary,
    uploadFromBuffer
};
