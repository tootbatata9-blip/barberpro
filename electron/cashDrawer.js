const net = require('net');

// Standard ESC/POS "kick drawer" pulse: ESC p m t1 t2
// Pin 2 (m=0), ~100ms on / 250ms off pulse — opens virtually every RJ11
// cash drawer wired through a thermal receipt printer.
const KICK_DRAWER_BYTES = Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]);

// The serialport package is a native module. It's an optional dependency:
// projects that only use a network-connected printer/drawer never need it,
// and don't need native compilation for it. We require it lazily so a
// missing/unbuilt module never breaks app startup — only serial drawers.
function loadSerialPort() {
  try {
    // eslint-disable-next-line global-require
    return require('serialport').SerialPort;
  } catch (err) {
    return null;
  }
}

function openViaNetwork(ip, port) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    const timeout = setTimeout(() => {
      socket.destroy();
      reject(new Error('timeout'));
    }, 4000);

    socket.connect(port, ip, () => {
      socket.write(KICK_DRAWER_BYTES, (err) => {
        clearTimeout(timeout);
        socket.end();
        if (err) reject(err);
        else resolve();
      });
    });

    socket.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

function openViaSerial(comPort, baudRate) {
  return new Promise((resolve, reject) => {
    const SerialPort = loadSerialPort();
    if (!SerialPort) {
      reject(new Error('serialport module not installed'));
      return;
    }
    const port = new SerialPort({ path: comPort, baudRate: baudRate || 9600 }, (err) => {
      if (err) {
        reject(err);
        return;
      }
      port.write(KICK_DRAWER_BYTES, (writeErr) => {
        port.drain(() => {
          port.close();
          if (writeErr) reject(writeErr);
          else resolve();
        });
      });
    });
  });
}

// config: { enabled, connectionType: 'network' | 'serial', ip, port, comPort, baudRate }
async function openCashDrawer(config) {
  if (!config || !config.enabled) return { ok: false, reason: 'disabled' };
  try {
    if (config.connectionType === 'serial') {
      await openViaSerial(config.comPort, config.baudRate);
    } else {
      await openViaNetwork(config.ip, Number(config.port) || 9100);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err.message || String(err) };
  }
}

module.exports = { openCashDrawer };
