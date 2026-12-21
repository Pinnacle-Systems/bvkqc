import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

import {
  employees, states, defectCorrection, countries, cities,
  departments, companies, branches, users, pages, roles, subscriptions, finYear,
  employeeCategories, pageGroup,
  party,
  partyCategories,


  project,
  processMaster,
  taxTemplate, taxTerm,
  termsAndCondition,
  dispatched,
  order,
  po,
  styleSheetRoutes,
  sendMail,
  excessQty,
  email, orderImport,
  controlPanel,
  TagType, LineMaster, sizeTable, allocation, aql,
  InchargeLineListMaster,
  defect, operationMaster, saql, machine, menu, defectGroup, machineOilLeakage, inlineQualityReport, criticalCheckPointReport, firstOutputInspection, branchType, currency, color, styleMaster, fusingMachineQualityCheck, endLineCheckingReport, measurementCheckReport, finalInspectionReport

} from './src/routes/index.js';


import { socketMain } from './src/sockets/socket.js';

const app = express()
app.use(express.json({ limit: "50mb" }))


app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content, Accept, Content-Type, Authorization"
  );
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, PATCH, OPTIONS"
  );
  next();
});
app.use(cors())

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

app.use(express.json())

const path = __dirname + '/client/build/';

app.use(express.static(path));


app.get('/', function (req, res) {
  res.sendFile(path + "index.html");
});

BigInt.prototype['toJSON'] = function () {
  return parseInt(this.toString());
};

app.use("/employees", employees);
app.use("/countries", countries);
app.use("/states", states);
app.use("/defectCorrection", defectCorrection)
app.use("/cities", cities);
app.use("/departments", departments);
app.use("/companies", companies);
app.use("/branches", branches);
app.use("/allocation", allocation);
app.use("/users", users);
app.use("/pages", pages);
app.use("/pageGroup", pageGroup);
app.use("/roles", roles);
app.use("/subscriptions", subscriptions);
app.use("/finYear", finYear);
app.use("/employeeCategories", employeeCategories);
app.use("/partyCategories", partyCategories);
app.use("/party", party);
app.use('/project', project),
  app.use("/process", processMaster);
app.use("/taxTemplate", taxTemplate);
app.use("/taxTerm", taxTerm);
app.use("/termsAndCondition", termsAndCondition);
app.use("/dispatched", dispatched);
app.use("/order", order);
app.use("/po", po);
app.use("/stylesheet", styleSheetRoutes)
app.use("/email", email)
app.use("/percentage", excessQty);
app.use("/orderImport", orderImport);
app.use("/controlPanel", controlPanel);
app.use("/tagType", TagType);
app.use("/lineMaster", LineMaster)
app.use("/sizeTable", sizeTable)
app.use("/aql", aql)
app.use("/saql", saql)

app.use("/InchargeLineList", InchargeLineListMaster)
app.use('/defects', defect)
app.use('/defectGroup', defectGroup)
app.use("/machine", machine)
app.use("/menu", menu)
app.use("/branchType", branchType)
app.use("/currency", currency)
app.use("/color", color)
app.use("/style", styleMaster)
app.use("/machineOilLeakage", machineOilLeakage)
app.use("/inlineQualityReport", inlineQualityReport)
app.use("/criticalCheckPointReport", criticalCheckPointReport)
app.use("/firstOutputInspection", firstOutputInspection)
app.use("/fusingMachineQualityCheck", fusingMachineQualityCheck)
app.use("/endLineCheckingReport", endLineCheckingReport)
app.use("/measurementCheckReport", measurementCheckReport)
app.use("/finalInspectionReport", finalInspectionReport)
app.use('/operation', operationMaster)
app.get("/retreiveFile/:fileName", (req, res) => {
  const { fileName } = req.params
  res.sendFile(__dirname + "/uploads/" + fileName);
})

app.use('/uploads', express.static('uploads'));

app.use("/sendMail", sendMail)




const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

io.on("connection", socketMain);

const PORT = process.env.PORT || 9057;
httpServer.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}.`);
});

