const mongoose = require("mongoose");
const dns = require("dns");
const net = require("net");

if (typeof dns.setDefaultResultOrder === "function") {
    dns.setDefaultResultOrder("ipv4first");
}
if (typeof net.setDefaultAutoSelectFamily === "function") {
    net.setDefaultAutoSelectFamily(false);
}

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGO_URI, {
            family: 4,
            compressors: ["zlib"],
            zlibCompressionLevel: 6,
            maxPoolSize: 25,
            minPoolSize: 2,
            maxIdleTimeMS: 120000,
            serverSelectionTimeoutMS: 8000,
            connectTimeoutMS: 10000,
            socketTimeoutMS: 45000,
            heartbeatFrequencyMS: 15000,
            retryReads: true,
            retryWrites: true,
        });
        console.log(`MongoDB Connected: ${conn.connection.host}`);
        return conn;
    } catch (error) {
        console.error(`MongoDB Connection Error: ${error.message}`);
        process.exit(1);
    }
};

module.exports = connectDB;
