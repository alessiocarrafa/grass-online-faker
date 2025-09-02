/**
 * Configuration file for Grass Proxy Network Client
 * 
 * This file contains all configuration options that can be modified
 * without changing the main application code.
 */

module.exports = {
    // WebSocket Configuration
    websocket: {
        // Available WebSocket endpoints for the Grass network
        urls: [
            'wss://proxy.wynd.network:4650',
            'wss://proxy.wynd.network:4444'
        ],

        // Connection timeout in milliseconds
        connectionTimeout: 30000,

        // Time to wait before attempting reconnection (ms)
        reconnectDelay: 5000,

        // Maximum number of reconnection attempts (0 = infinite)
        maxReconnectAttempts: 0
    },

    // Health Monitoring
    monitoring: {
        // Interval between ping messages (ms)
        pingInterval: 20 * 1000,

        // Maximum time without messages before reconnection (seconds)
        messageTimeout: 29,

        // Maximum failed send attempts before reconnection
        maxSafeSendFails: 3
    },

    // HTTP Configuration
    http: {
        // Timeout for HTTP requests (ms)
        requestTimeout: 30000,

        // Maximum number of redirects to follow
        maxRedirects: 5,

        // User agent string for HTTP requests
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36'
    },

    // Application Metadata
    application: {
        // Version reported to the Grass network
        version: '3.3.2',

        // Device type identifier
        deviceType: 'extension'
    },

    // Logging Configuration
    logging: {
        // Default log level if not specified by environment
        defaultLevel: 'info',

        // Enable/disable pretty printing in development
        prettyPrint: true,

        // Include timestamp in logs
        includeTimestamp: true,

        // Fields to ignore in pretty printing
        ignoredFields: ['pid', 'hostname']
    },

    // Security Configuration
    security: {
        // Enable input validation for incoming messages
        validateInput: true,

        // Maximum message size (bytes)
        maxMessageSize: 1024 * 1024, // 1MB

        // Rate limiting (messages per second)
        rateLimit: 100
    }
};
