import React from "react";
import ReactDOM from "react-dom/client";
import { Refine, useList } from "@refinedev/core";
import dataProvider from "@refinedev/simple-rest";

const API_URL = "http://localhost:4000";

function Tournaments() {
  const { data, isLoading } = useList({ resource: "tournaments" });
  if (isLoading) return <p>Loading...</p>;
  return (
    <ul>
      {data?.data.map((t: any) => (
        <li key={t.id}>{t.tournamentName} ({t.country}, {t.startDate})</li>
      ))}
    </ul>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Refine dataProvider={dataProvider(API_URL)} resources={[{ name: "tournaments" }]}>
      <h1>Esports Tournament Manager</h1>
      <Tournaments />
    </Refine>
  </React.StrictMode>
);
