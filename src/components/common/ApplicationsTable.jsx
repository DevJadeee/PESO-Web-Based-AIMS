import { demoApplicants } from '../../services/demoData'

function StatusBadge({ status }) {
  const safeStatus = status || 'Pending'
  return <span className={`badge ${safeStatus.toLowerCase().replace(' ', '-')}`}>{safeStatus}</span>
}

export default function ApplicationsTable({ rows = demoApplicants, program }) {
  const safeRows = Array.isArray(rows) ? rows : []
  const filtered = program ? safeRows.filter((row) => row.program === program) : safeRows
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date & Time</th>
            <th>Applicant Name</th>
            <th>Program</th>
            <th>Purpose / Position</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((row) => (
            <tr key={row.id}>
              <td>
                <strong>{row.date || 'N/A'}</strong>
                <small>09:30 AM</small>
              </td>
              <td>
                <strong className="link-text">{row.name || 'Anonymous Applicant'}</strong>
                <small>{row.code || 'N/A'}</small>
              </td>
              <td>
                <span className={`program-pill ${(row.program || 'JOB').toLowerCase()}`}>
                  {row.program || 'N/A'}
                </span>
              </td>
              <td>{row.purpose || 'General Application'}</td>
              <td>
                <StatusBadge status={row.status} />
              </td>
              <td>
                <button
                  className="table-action"
                  onClick={() => alert(`Opening application ${row.code}`)}
                >
                  View
                </button>
                <button className="table-action">⋮</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
