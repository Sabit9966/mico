const { uploadFromBuffer } = require('./cloudinary');

// Create a small 1x1 pixel transparent GIF buffer
const buffer = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

async function testUpload() {
    console.log('Testing Cloudinary Integrity...');
    try {
        const result = await uploadFromBuffer(buffer, 'test_integrity');
        console.log('--- CLOUDINARY SUCCESS ---');
        console.log('URL:', result.secure_url);
    } catch (err) {
        console.error('--- CLOUDINARY FAILURE ---');
        console.error(err.message);
    }
}

testUpload();
