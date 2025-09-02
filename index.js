/**
 * Grass Proxy Network Client
 * 
 * A WebSocket client for connecting to the Grass proxy network.
 * Handles authentication, HTTP requests forwarding, and maintains
 * persistent connections with automatic reconnection capabilities.
 * 
 * Official Grass Network: https://app.grass.io
 * 
 * Features:
 * - WebSocket connection management with automatic reconnection
 * - SOCKS5 proxy support
 * - HTTP request forwarding
 * - Authentication handling
 * - Health monitoring with ping/pong
 * - Comprehensive logging with Pino
 * 
 * @author Alessio Carrafa
 * @version 2.0.0
 * @see https://app.grass.io
 */

const WebSocket = require('ws');
const axios = require('axios');
const { v4: uuidv4, v5: uuidv5 } = require('uuid');
const { SocksProxyAgent } = require('socks-proxy-agent');
const pino = require('pino');

// ==================== CONFIGURATION ====================

/**
 * Configuration object containing all application settings
 */
const CONFIG = {
  // WebSocket endpoints for the Grass network
  WEBSOCKET_URLS: [
    'wss://proxy.wynd.network:4650',
    'wss://proxy.wynd.network:4444'
  ],

  // Connection settings
  RECONNECT_DELAY: 5000,        // Delay before attempting to reconnect (ms)
  PING_INTERVAL: 20 * 1000,     // Ping interval (ms)
  MESSAGE_TIMEOUT: 29,          // Max seconds without message before reconnect
  SAFE_SEND_MAX_FAILS: 3,       // Max failed safeSend attempts before reconnect

  // Application metadata
  APP_VERSION: '3.3.2',
  DEVICE_TYPE: 'extension',

  // HTTP headers
  USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36'
};

/**
 * WebSocket connection states
 */
const CONNECTION_STATE = {
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3,
};

// ==================== LOGGING SETUP ====================

/**
 * Logger configuration with Pino
 * Provides structured logging with different levels and pretty printing in development
 */
const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'yyyy-mm-dd HH:MM:ss',
      ignore: 'pid,hostname'
    }
  }
});

// ==================== APPLICATION STATE ====================

/**
 * Application state management
 */
class AppState {
  constructor() {
    this.websocket = null;
    this.pingIntervalID = null;
    this.restartInitID = null;
    this.safeSendFails = 0;
    this.lastMessageReceived = this.getUnixTimestamp();
    this.connectionAttempts = 0;
    this.userId = process.argv[2] ?? '2efc3IZMPN6Zg2K6YJ778ihM263';
    this.socks5Proxy = process.argv[3] ?? '';
  }

  /**
   * Get current Unix timestamp
   * @returns {number} Current timestamp in seconds
   */
  getUnixTimestamp() {
    return Math.floor(Date.now() / 1000);
  }

  /**
   * Reset safe send failure counter
   */
  resetSafeSendFails() {
    this.safeSendFails = 0;
  }

  /**
   * Increment safe send failure counter
   * @returns {number} Current failure count
   */
  incrementSafeSendFails() {
    return ++this.safeSendFails;
  }

  /**
   * Clear all intervals and timeouts
   */
  clearTimers() {
    if (this.pingIntervalID) {
      clearInterval(this.pingIntervalID);
      this.pingIntervalID = null;
    }
    if (this.restartInitID) {
      clearTimeout(this.restartInitID);
      this.restartInitID = null;
    }
  }
}

// Global application state
const appState = new AppState();

// ==================== UTILITY FUNCTIONS ====================

/**
 * HTTP headers used for requests
 */
const getCustomHeaders = () => ({
  'User-Agent': CONFIG.USER_AGENT
});

/**
 * Generate browser ID based on proxy or user ID
 * @returns {string} Generated browser ID
 */
const generateBrowserId = () => {
  return uuidv5(appState.socks5Proxy || appState.userId, uuidv5.URL);
};

// ==================== HTTP REQUEST HANDLER ====================

/**
 * Performs HTTP requests as requested by the proxy network
 * @param {Object} options - Request options containing url, method, headers, body
 * @returns {Promise<Object>} Response object with status, headers, and body
 */
const performHttpRequest = async (options) => {
  const requestId = uuidv4();

  logger.info({
    requestId,
    method: options.method,
    url: options.url
  }, 'Processing HTTP request');

  try {
    const config = {
      method: options.method,
      url: options.url,
      headers: {
        ...getCustomHeaders(),
        ...options.headers
      },
      timeout: 30000, // 30 second timeout
      maxRedirects: 5
    };

    // Add request body if present
    if (options.body) {
      config.data = Buffer.from(options.body, 'base64');
    }

    const response = await axios(config);

    logger.info({
      requestId,
      status: response.status,
      contentLength: response.data ? response.data.length : 0
    }, 'HTTP request completed successfully');

    return {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
      body: Buffer.from(response.data).toString('base64')
    };

  } catch (error) {
    logger.error({
      requestId,
      error: error.message,
      code: error.code,
      status: error.response?.status
    }, 'HTTP request failed');

    return {
      status: error.response?.status || 500,
      statusText: error.response?.statusText || 'Internal Server Error',
      headers: error.response?.headers || {},
      body: Buffer.from(error.message).toString('base64')
    };
  }
};

// ==================== RPC MESSAGE HANDLERS ====================

/**
 * Creates a PONG response
 * @returns {Object} PONG message object
 */
const createPongResponse = () => ({
  action: 'PONG',
  data: {}
});

/**
 * RPC message handlers for different action types
 */
const rpcHandlers = {
  /**
   * Handles PING messages
   * @returns {Object} PONG response
   */
  PING: () => {
    logger.debug('Received PING, responding with PONG');
    return createPongResponse();
  },

  /**
   * Handles PONG messages
   * @returns {Object} PONG response
   */
  PONG: () => {
    logger.debug('Received PONG');
    return createPongResponse();
  },

  /**
   * Handles HTTP request forwarding
   * @param {Object} data - Request data
   * @returns {Promise<Object>} HTTP response wrapped in RPC format
   */
  HTTP_REQUEST: async (data) => {
    logger.info({ requestId: data.id }, 'Processing HTTP_REQUEST');

    const httpResponse = await performHttpRequest(data);

    return {
      action: 'HTTP_REQUEST',
      data: {
        id: data.id,
        origin_action: 'HTTP_REQUEST',
        result: httpResponse
      }
    };
  },

  /**
   * Handles authentication requests
   * @param {Object} data - Auth data
   * @returns {Object} Authentication response
   */
  AUTH: (data) => {
    logger.info({ userId: appState.userId }, 'Processing AUTH request');

    return {
      action: 'AUTH',
      data: {
        id: data.id,
        origin_action: 'AUTH',
        result: {
          browser_id: generateBrowserId(),
          user_id: appState.userId,
          user_agent: CONFIG.USER_AGENT,
          timestamp: appState.getUnixTimestamp(),
          device_type: CONFIG.DEVICE_TYPE,
          version: CONFIG.APP_VERSION
        }
      }
    };
  }
};

/**
 * Handles incoming RPC messages
 * @param {Object} message - Parsed WebSocket message
 * @returns {Promise<Object|null>} Response object or null if no response needed
 */
const handleRPCMessage = async (message) => {
  // Clear restart timer on message receipt
  if (appState.restartInitID) {
    logger.debug('Clearing restart timer due to message receipt');
    clearTimeout(appState.restartInitID);
    appState.restartInitID = null;
  }

  const handler = rpcHandlers[message.action];
  if (!handler) {
    logger.warn({ action: message.action }, 'No handler found for action');
    return null;
  }

  try {
    logger.debug({ action: message.action, messageId: message.id }, 'Handling RPC message');
    return await handler({ ...message.data, id: message.id });
  } catch (error) {
    logger.error({
      action: message.action,
      messageId: message.id,
      error: error.message
    }, 'Error handling RPC message');
    return null;
  }
};

// ==================== WEBSOCKET MANAGEMENT ====================

/**
 * WebSocket connection manager class
 */
class WebSocketManager {
  /**
   * Adds a safe send method to the WebSocket instance
   * @param {WebSocket} ws - WebSocket instance
   */
  static addSafeSendMethod(ws) {
    ws.safeSend = (data) => {
      if (ws.readyState === CONNECTION_STATE.OPEN) {
        ws.send(data);
        appState.resetSafeSendFails();
        return true;
      } else {
        logger.warn({
          readyState: ws.readyState,
          failCount: appState.incrementSafeSendFails()
        }, 'WebSocket not open, cannot send message');

        if (appState.safeSendFails > CONFIG.SAFE_SEND_MAX_FAILS) {
          logger.error('Too many failed safeSend attempts, triggering reconnection');
          this.handleReconnection(ws);
        }
        return false;
      }
    };
  }

  /**
   * Handles WebSocket reconnection
   * @param {WebSocket} ws - WebSocket instance to close
   */
  static handleReconnection(ws) {
    try {
      ws.close();
    } catch (error) {
      logger.debug({ error: error.message }, 'Error closing WebSocket');
    }

    appState.clearTimers();
    appState.restartInitID = setTimeout(() => {
      initializeWebSocket();
    }, CONFIG.RECONNECT_DELAY);
  }

  /**
   * Sets up ping interval for connection health monitoring
   * @param {WebSocket} ws - WebSocket instance
   */
  static setupPingInterval(ws) {
    appState.pingIntervalID = setInterval(() => {
      const timeSinceLastMessage = appState.getUnixTimestamp() - appState.lastMessageReceived;

      // Check if connection is stale
      if (timeSinceLastMessage > CONFIG.MESSAGE_TIMEOUT || ws.readyState === CONNECTION_STATE.CLOSED) {
        logger.warn({
          timeSinceLastMessage,
          readyState: ws.readyState
        }, 'Connection appears stale, reconnecting');

        this.handleReconnection(ws);
        return;
      }

      // Send ping
      const pingMessage = JSON.stringify({
        action: 'PING',
        data: {
          id: uuidv4(),
          version: '1.0.0',
          action: 'PING',
          data: {}
        }
      });

      logger.debug('Sending ping');
      ws.safeSend(pingMessage);
    }, CONFIG.PING_INTERVAL);
  }
}

/**
 * Initializes WebSocket connection with automatic reconnection
 */
const initializeWebSocket = () => {
  const websocketUrl = CONFIG.WEBSOCKET_URLS[appState.connectionAttempts++ % CONFIG.WEBSOCKET_URLS.length];

  logger.info({
    url: websocketUrl,
    attempt: appState.connectionAttempts,
    proxy: appState.socks5Proxy || 'none'
  }, 'Attempting WebSocket connection');

  const wsConfig = {};

  // Configure proxy if provided
  if (appState.socks5Proxy) {
    wsConfig.agent = new SocksProxyAgent(appState.socks5Proxy);
  }

  appState.websocket = new WebSocket(websocketUrl, wsConfig);

  // Add safe send method
  WebSocketManager.addSafeSendMethod(appState.websocket);

  // ==================== EVENT HANDLERS ====================

  appState.websocket.on('open', () => {
    logger.info('WebSocket connection established successfully');
    appState.clearTimers();
    appState.resetSafeSendFails();
    WebSocketManager.setupPingInterval(appState.websocket);
  });

  appState.websocket.on('message', async (data) => {
    appState.lastMessageReceived = appState.getUnixTimestamp();

    try {
      logger.debug({ message: data.toString() }, 'Received WebSocket message');

      const parsedMessage = JSON.parse(data);
      const response = await handleRPCMessage(parsedMessage);

      if (response) {
        const responseData = JSON.stringify(response.data);
        logger.debug({ response: responseData }, 'Sending response');
        appState.websocket.safeSend(responseData);
      }
    } catch (error) {
      logger.error({
        error: error.message,
        rawData: data.toString()
      }, 'Error processing WebSocket message');
    }
  });

  appState.websocket.on('error', (error) => {
    logger.error({
      error: error.message,
      code: error.code
    }, 'WebSocket error occurred');
  });

  appState.websocket.on('close', (code, reason) => {
    logger.warn({
      code,
      reason: reason.toString()
    }, 'WebSocket connection closed, scheduling reconnection');

    appState.clearTimers();
    appState.restartInitID = setTimeout(() => {
      initializeWebSocket();
    }, CONFIG.RECONNECT_DELAY);
  });
};

// ==================== APPLICATION STARTUP ====================

/**
 * Main application entry point
 */
const main = () => {
  logger.info({
    userId: appState.userId,
    proxy: appState.socks5Proxy || 'none',
    version: CONFIG.APP_VERSION
  }, 'Starting Grass Proxy Network Client');

  // Validate required parameters
  if (!appState.userId) {
    logger.error('User ID is required as first argument');
    process.exit(1);
  }

  if (!appState.socks5Proxy) {
    logger.warn('No SOCKS5 proxy provided, connections may be limited');
  }

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    logger.info('Received SIGINT, shutting down gracefully');
    appState.clearTimers();
    if (appState.websocket) {
      appState.websocket.close();
    }
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    logger.info('Received SIGTERM, shutting down gracefully');
    appState.clearTimers();
    if (appState.websocket) {
      appState.websocket.close();
    }
    process.exit(0);
  });

  // Start the WebSocket connection
  initializeWebSocket();
};

// Start the application
main();
