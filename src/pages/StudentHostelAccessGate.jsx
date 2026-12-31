import StudentRoomLinkPage from './StudentRoomLinkPage.jsx'

// Chuka House Connect is free to access. Rent and deposits remain landlord charges
// agreed directly between the student and landlord; the platform never charges access fees.
export default function StudentHostelAccessGate({ view, student }) {
  return <StudentRoomLinkPage view={view} student={student}/>
}
