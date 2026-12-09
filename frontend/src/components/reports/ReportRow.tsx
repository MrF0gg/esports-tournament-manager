import Table from "../ui/Table";
import { cellText, type DetailedReport } from "./reportsConfig";

function ReportRow({ row, report }: { row: any; report: DetailedReport }) {
  return (
    <Table.Row>
      {report.columns.map((c, i) => (
        <div key={c} className={`${report.numeric.includes(c) ? "ui-cell--num" : ""} ${i === 0 ? "ui-cell--name" : ""}`}>
          {cellText(row[c])}
        </div>
      ))}
    </Table.Row>
  );
}

export default ReportRow;
