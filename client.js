const ModbusRTU = require("modbus-serial");

const { parseBatteryRegisters } = require("./battery-data");

const SERVER_IP = "127.0.0.1";
const PORT = 1502;
const UNIT_ID = 1;

const client = new ModbusRTU();

async function pollBatteryData() {
  try {
    // 读取 0 到 32，共 33 个寄存器
    const response = await client.readHoldingRegisters(0, 33);
    const snapshot = parseBatteryRegisters(response.data);

    let statusStr = "待机";
    if (snapshot.isDischarging) statusStr = "放电中";
    if (snapshot.isCharging) statusStr = "充电中";

    // =========================================
    // 打印高仿真工业监控大屏
    // =========================================
    const time = new Date().toLocaleTimeString();
    console.clear();
    console.log(`\n🕒 [${time}] 🔋 5MW 储能数字孪生终端`);
    console.log(`=================================================`);
    console.log(` ⚡ 运行状态    :  ${statusStr} `);
    console.log(` 🔋 系统 SOC    :  ${snapshot.soc.toFixed(2)} %`);
    console.log(
      ` 🔌 单体电压    :  ${snapshot.minVoltage.toFixed(2)} V ~ ${snapshot.maxVoltage.toFixed(2)} V`,
    );
    console.log(
      ` 🌡️  电芯温度    :  ${snapshot.minTemp.toFixed(1)} ℃ ~ ${snapshot.maxTemp.toFixed(1)} ℃`,
    );
    console.log(` ----------------------------------------------- `);
    console.log(
      ` ⚙️  电池侧功率  :  ${snapshot.activePower.toFixed(2)} kW  (电芯实际发出的功率)`,
    );

    // 动态计算损耗并在面板上高亮显示
    const powerDiff = Math.abs(snapshot.activePower) - Math.abs(snapshot.meterPower);
    let meterNote = "(完美输出)";
    if (powerDiff > 0)
      meterNote = `(⚠️ 已扣除辅电/空调损耗 ${powerDiff.toFixed(0)} kW)`;

    console.log(` 🏢 并网侧电表  :  ${snapshot.meterPower} kW  ${meterNote}`);
    console.log(` ----------------------------------------------- `);
    console.log(` 📦 累计充电量  :  ${snapshot.totalCharge} kWh`);
    console.log(` 📦 累计放电量  :  ${snapshot.totalDischarge} kWh`);
    console.log(`=================================================\n`);
  } catch (err) {
    console.error("❌ 读取数据失败:", err.message);
  }
}

async function startClient() {
  try {
    await client.connectTCP(SERVER_IP, { port: PORT });
    client.setID(UNIT_ID);
    setInterval(pollBatteryData, 1000);
  } catch (err) {
    setTimeout(startClient, 5000);
  }
}

startClient();
