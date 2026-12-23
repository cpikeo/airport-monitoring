import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./airport/App";
import { installLocalApi } from "./local/localApi";

installLocalApi();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
