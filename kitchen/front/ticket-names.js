// Manage -> Tools -> Ticket name cheat sheet (Mitch 2026-12-29): what the
// ticket name and item notes can say to the kitchen, on one letter page to
// print and keep by the register (front/ticket-names.html).
// Loaded by front.html after its own script, which shares its helpers as
// window.Front (see "Manage" there).
(() => {
  Front.tools["ticket-names"] = () => Front.screen({ title: "Ticket name cheat sheet", back: true,
    body: `<iframe class="pr-frame" id="tn-frame" src="/front/ticket-names.html" title="The cheat sheet, as it prints"></iframe>
      <p class="m-note">Letter paper, one page, black ink. Keep it by the register.</p>`,
    buttons: [{ label: "Print", act: "tn-print", kind: "primary" }] });

  Front.acts["tn-print"] = () => {
    const frame = document.getElementById("tn-frame");
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };
})();
