import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dropdown, type DropdownOption } from "@/components/dropdown";

const fruitOptions: DropdownOption[] = [
  { value: "apple", label: "Apple" },
  { value: "banana", label: "Banana" },
  { value: "cherry", label: "Cherry" },
];

describe("Dropdown", () => {
  it("uses combobox, listbox and option roles and selects with a click", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { container } = render(
      <Dropdown label="Fruit" value="apple" options={fruitOptions} onChange={onChange} />,
    );

    expect(container.querySelector("select")).toBeNull();
    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const listbox = screen.getByRole("listbox", { name: "Fruit" });
    const options = within(listbox).getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: "Banana" })).toHaveAttribute(
      "aria-selected",
      "false",
    );

    await user.click(screen.getByRole("option", { name: "Banana" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("banana");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("opens with the keyboard, moves with arrows and selects with Enter", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Dropdown label="Fruit" value="apple" options={fruitOptions} onChange={onChange} />);

    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    trigger.focus();

    await user.keyboard("{ArrowDown}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute("aria-selected", "true");
    expect(trigger).toHaveAttribute("aria-activedescendant");
    const firstActive = trigger.getAttribute("aria-activedescendant") ?? "";
    expect(firstActive).toContain("option-0");

    await user.keyboard("{ArrowDown}");
    expect(trigger.getAttribute("aria-activedescendant")).toContain("option-1");

    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("banana");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("wraps upward, skips disabled options and closes on Escape", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const options: DropdownOption[] = [
      { value: "apple", label: "Apple" },
      { value: "banana", label: "Banana", disabled: true },
      { value: "cherry", label: "Cherry" },
    ];
    render(<Dropdown label="Fruit" value="apple" options={options} onChange={onChange} />);

    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    await user.click(trigger);
    await user.keyboard("{ArrowUp}{Escape}");

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(trigger.getAttribute("aria-activedescendant")).toContain("option-2");
    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledWith("cherry");
  });

  it("searches long lists, moves through results and selects with Enter", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const options: DropdownOption[] = [
      "Alpha",
      "Beta",
      "Gamma",
      "Delta",
      "Epsilon",
      "Zeta",
      "Eta",
      "Theta",
      "Iota",
    ].map((label) => ({ value: label.toLowerCase(), label }));

    render(<Dropdown label="Letter" value="alpha" options={options} onChange={onChange} />);

    const trigger = screen.getByRole("combobox", { name: "Letter" });
    await user.click(trigger);

    const search = screen.getByRole("searchbox", { name: "Search Letter" });
    expect(search).toHaveFocus();

    await user.keyboard("zeta");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: "Zeta" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Beta" })).not.toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("zeta");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("ignores Enter when search results are empty", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const options = [
      "Alpha",
      "Beta",
      "Gamma",
      "Delta",
      "Epsilon",
      "Zeta",
      "Eta",
      "Theta",
      "Iota",
    ].map((label) => ({ value: label.toLowerCase(), label }));

    render(<Dropdown label="Letter" value="alpha" options={options} onChange={onChange} />);

    await user.click(screen.getByRole("combobox", { name: "Letter" }));
    await user.keyboard("no-match{Enter}");

    expect(screen.getByText("No options found.")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes on an outside click without changing the value", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <div>
        <Dropdown label="Fruit" value="apple" options={fruitOptions} onChange={onChange} />
        <button type="button">Outside</button>
      </div>,
    );

    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    expect(screen.getByRole("listbox", { name: "Fruit" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not open when disabled", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <Dropdown label="Fruit" value="apple" options={fruitOptions} onChange={onChange} disabled />,
    );

    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    expect(trigger).toBeDisabled();
    await user.click(trigger);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
