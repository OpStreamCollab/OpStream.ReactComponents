import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CustomerForm } from "./CustomerForm";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CustomerForm />
  </StrictMode>,
);
