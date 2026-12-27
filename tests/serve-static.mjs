import express from "express";
import config from "../vercel.json" with { type: "json" };
const app = express();
app.use((req, res, next) => {
  for (const { key, value } of config.headers[0].headers)
    res.setHeader(key, value);
  next();
});
app.use(express.static("dist-static"));
app.listen(3345, "127.0.0.1");
