import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent, within } from "@testing-library/react"
import { Drawer } from "@/components/ui/drawer"
import { Stepper } from "@/components/ui/stepper"
import { Timeline } from "@/components/ui/timeline"
import { QRBlock } from "@/components/ui/qr-block"
import { DigitalCard } from "@/components/ui/digital-card"

describe("Drawer", () => {
  it("renders a named dialog with its content when open", () => {
    render(
      <Drawer open onOpenChange={() => {}} title="Filters" description="Narrow the list">
        <p>Class 4</p>
      </Drawer>,
    )
    const dialog = screen.getByRole("dialog", { name: "Filters" })
    expect(within(dialog).getByText("Class 4")).toBeTruthy()
    expect(dialog.getAttribute("data-side")).toBe("end")
  })

  it("renders nothing when closed", () => {
    render(
      <Drawer open={false} onOpenChange={() => {}} title="Filters">
        <p>Hidden</p>
      </Drawer>,
    )
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("closes through the labelled close button", () => {
    const onOpenChange = vi.fn()
    render(
      <Drawer open onOpenChange={onOpenChange} title="Details" closeLabel="Close details" side="bottom">
        <p>Body</p>
      </Drawer>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Close details" }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

describe("Stepper", () => {
  const steps = [
    { id: "details", label: "Details" },
    { id: "guardians", label: "Guardians" },
    { id: "review", label: "Review" },
  ]

  it("marks the current step and completes earlier ones", () => {
    render(<Stepper steps={steps} currentIndex={1} ariaLabel="Registration" />)
    const list = screen.getByRole("list", { name: "Registration" })
    const items = within(list).getAllByRole("listitem")
    expect(items[1].getAttribute("aria-current")).toBe("step")
    expect(items[0].getAttribute("aria-current")).toBeNull()
    expect(within(items[0]).getByText("Done:", { exact: false })).toBeTruthy()
    expect(within(items[2]).getByText("Not started:", { exact: false })).toBeTruthy()
  })

  it("flags the current step when it has an error", () => {
    render(<Stepper steps={steps} currentIndex={2} hasError />)
    expect(screen.getByText("Needs attention:", { exact: false })).toBeTruthy()
  })
})

describe("Timeline", () => {
  it("lists items in the order given", () => {
    render(
      <Timeline
        items={[
          { id: "a", time: "Today 08:10", title: "Fee reminder", tone: "warning" },
          { id: "b", time: "Yesterday", title: "Payment received", tone: "success" },
        ]}
      />,
    )
    const items = screen.getAllByRole("listitem")
    expect(items).toHaveLength(2)
    expect(items[0].textContent).toContain("Fee reminder")
    expect(items[1].textContent).toContain("Payment received")
  })

  it("shows the empty label when there are no items", () => {
    render(<Timeline items={[]} emptyLabel="No activity yet." />)
    expect(screen.getByText("No activity yet.")).toBeTruthy()
    expect(screen.queryByRole("list")).toBeNull()
  })
})

describe("QRBlock", () => {
  it("draws an accessible SVG code for a value", () => {
    const { container } = render(<QRBlock value="pickup-42" label="Pickup code" />)
    const svg = screen.getByRole("img", { name: "Pickup code" })
    expect(svg.tagName.toLowerCase()).toBe("svg")
    expect(container.querySelector("svg")).not.toBeNull()
  })

  it("draws no code and shows the missing state when there is no value", () => {
    const { container } = render(<QRBlock value={null} label="Pickup code" missingLabel="No pickup code yet" />)
    expect(screen.getByRole("status").textContent).toBe("No pickup code yet")
    expect(container.querySelector("svg")).toBeNull()
  })
})

describe("DigitalCard", () => {
  const base = {
    schoolName: "Bright Future Academy",
    holderName: "Hanna Kebede",
    holderRole: "Student · Class 4B",
    cardNumber: "BF-2001",
    validUntil: "30 Jun 2027",
  }

  it("shows school, holder, number and validity on the front", () => {
    render(<DigitalCard {...base} photoUrl="https://files.example/photo.jpg" />)
    const card = screen.getByRole("article", { name: "School card, Hanna Kebede" })
    expect(within(card).getByText("Bright Future Academy")).toBeTruthy()
    expect(within(card).getByText("BF-2001")).toBeTruthy()
    expect(within(card).getByText("Valid until 30 Jun 2027")).toBeTruthy()
    expect(within(card).getByText("School card")).toBeTruthy()
  })

  it("shows initials and a missing-photo note instead of a broken image", () => {
    const { container } = render(<DigitalCard {...base} photoUrl={null} />)
    expect(screen.getByRole("img", { name: "Photo missing" }).textContent).toBe("HK")
    expect(container.querySelector("img")).toBeNull()
  })

  it("states on the back that it is not a government ID", () => {
    render(<DigitalCard {...base} side="back" backNote="If found, return to the school office." />)
    expect(screen.getByText(/not a government identity document/)).toBeTruthy()
    expect(screen.getByText("If found, return to the school office.")).toBeTruthy()
  })
})
