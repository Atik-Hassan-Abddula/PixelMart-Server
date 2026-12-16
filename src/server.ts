
import app from "./app.js";
import { env } from "./config/env.js";

app.listen(env.PORT, () => {
  console.log(
    `PixelMart API running at http://localhost:${env.PORT}`
  );
  console.log(`Environment: ${env.NODE_ENV}`);
});
