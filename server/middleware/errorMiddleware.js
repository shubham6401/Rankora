const notFound = (req, res, next) => {
    const error = new Error(`Not Found - ${req.originalUrl}`);
    res.status(404);
    next(error);
};

const errorHandler = (err, req, res, next) => {
    let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
    let message = err.message || "Internal Server Error";

    // Handle Multer / Cloudinary file upload validation errors cleanly as 400
    if (err.name === "MulterError" || /unsupported|invalid image|extension|file format|file size/i.test(message)) {
        statusCode = 400;
        if (err.code === "LIMIT_FILE_SIZE") {
            message = "Uploaded file exceeds maximum allowed size (15 MB).";
        }
    }

    console.error("Backend Error:", err);
    res.status(statusCode).json({
        success: false,
        message,
        stack: process.env.NODE_ENV === "production" ? null : err.stack,
    });
};

module.exports = { notFound, errorHandler };
