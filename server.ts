import { serve } from "xanix/server";
import express from "express";
const app = express();
const port = 3000;

app.use(serve);

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
