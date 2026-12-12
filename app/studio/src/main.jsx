// The page's entry: mounts the studio and loads its styles.
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import "./styles/index.css";

createRoot(document.getElementById("app")).render(<App />);
