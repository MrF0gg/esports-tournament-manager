import Table from "../ui/Table";
import { Pagination } from "../ui/TableOperations";
import ReportRow from "./ReportRow";
import { columnTitle, detailedReports } from "./reportsConfig";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

/** A detailed (complex) report as a table: search, sort and pages come from the URL. */
function ReportTable({ name }: { name: string }) {
  const report = detailedReports[name];
  const { isLoading, error, rows, count, pageSize } = useTableQuery(`/reports/${name}`, {
    defaultSort: report.defaultSort,
    params: { search: `${report.searchIn}_like` },
  });

  if (isLoading && !rows.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <Table columns={report.columns.map((c) => (report.numeric.includes(c) ? "1fr" : "1.6fr")).join(" ")}>
      <Table.Header>
        {report.columns.map((c) => (
          <div key={c} className={report.numeric.includes(c) ? "ui-cell--num" : undefined}>{columnTitle(c)}</div>
        ))}
      </Table.Header>
      <Table.Body data={rows} empty="No rows match your search." render={(row) => <ReportRow key={JSON.stringify(row)} row={row} report={report} />} />
      <Table.Footer>
        <Pagination count={count} pageSize={pageSize} />
      </Table.Footer>
    </Table>
  );
}

export default ReportTable;
