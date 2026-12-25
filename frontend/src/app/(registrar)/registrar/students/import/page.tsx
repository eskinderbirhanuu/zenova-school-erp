"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { StudentImportWorkflow } from "@/components/students/student-import-workflow"

export default function StudentImportPage() {
  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Link href="/registrar/students">
          <Button variant="outline" size="sm">Back to students</Button>
        </Link>
      </div>
      <StudentImportWorkflow />
    </div>
  )
}
