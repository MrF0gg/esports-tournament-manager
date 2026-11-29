import { RouterProvider } from "react-router";
import { router } from "./routing";

export default function App() {
  return <RouterProvider router={router} />;
}