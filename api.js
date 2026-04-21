const http = require("node:http");

const express = require("express");
const ModbusRTU = require("modbus-serial");
const { WebSocketServer } = require("ws");

const { parseBatteryRegisters } = require("./battery-data");

const MODBUS_HOST = process.env.MODBUS_HOST || "127.0.0.1";
const MODBUS_PORT = Number(process.env.MODBUS_PORT || 1502);
const MODBUS_UNIT_ID = Number(process.env.MODBUS_UNIT_ID || 1);
const API_PORT = Number(process.env.API_PORT || 3000);
const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS || 1000);

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const client = new ModbusRTU();

let latestSnapshot = null;
let lastError = null;
let connectInFlight = null;

async function ensureConnection() {
  if (client.isOpen) return;
  if (connectInFlight) {
    await connectInFlight;
    return;
  }

  connectInFlight = client
    .connectTCP(MODBUS_HOST, { port: MODBUS_PORT })
    .then(() => {
      client.setID(MODBUS_UNIT_ID);
    })
    .finally(() => {
      connectInFlight = null;
    });

  await connectInFlight;
}

function broadcast(message) {
  const payload = JSON.stringify(message);

  for (const socket of wss.clients) {
    if (socket.readyState === socket.OPEN) {
      socket.send(payload);
    }
  }
}

async function pollSnapshot() {
  try {
    await ensureConnection();
    const response = await client.readHoldingRegisters(0, 33);
    latestSnapshot = {
      timestamp: new Date().toISOString(),
      ...parseBatteryRegisters(response.data),
    };
    lastError = null;
    broadcast({ type: "battery:update", data: latestSnapshot });
  } catch (error) {
    lastError = error.message;
    latestSnapshot = null;

    if (client.isOpen) {
      client.close(() => {});
    }

    broadcast({
      type: "battery:error",
      error: lastError,
      timestamp: new Date().toISOString(),
    });
  }
}

app.get("/api/battery", (request, response) => {
  if (!latestSnapshot) {
    response.status(503).json({
      error: lastError || "Battery snapshot is not available yet.",
    });
    return;
  }

  response.json(latestSnapshot);
});

server.on("upgrade", (request, socket, head) => {
  if (request.url !== "/ws") {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit("connection", ws, request);
  });
});

wss.on("connection", (ws) => {
  if (latestSnapshot) {
    ws.send(JSON.stringify({ type: "battery:update", data: latestSnapshot }));
    return;
  }

  ws.send(
    JSON.stringify({
      type: "battery:error",
      error: lastError || "Battery snapshot is not available yet.",
      timestamp: new Date().toISOString(),
    }),
  );
});

server.listen(API_PORT, () => {
  console.log(
    `[api] Battery API listening on http://0.0.0.0:${API_PORT} and ws://0.0.0.0:${API_PORT}/ws`,
  );
  pollSnapshot();
  setInterval(pollSnapshot, POLL_INTERVAL_MS);
});
