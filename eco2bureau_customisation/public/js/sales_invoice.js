frappe.ui.form.on("Sales Invoice", {
    async before_save(frm) {
        await add_gasoline_charge(frm);
    },

    async refresh(frm) {
        const charge_item = await frappe.db.get_single_value(
            "Gasoline Surcharge Settings",
            "gasoline_charge_item"
        );

        if (charge_item) {
            hideRow(frm, charge_item);
        }
    }
});


frappe.ui.form.on("Sales Invoice Item", {
    async rate(frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        const charge_item = await frappe.db.get_single_value(
            "Gasoline Surcharge Settings",
            "gasoline_charge_item"
        );

        if (row.item_code === charge_item) {
            return;
        }

        await add_gasoline_charge(frm);
    },

    async qty(frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        const charge_item = await frappe.db.get_single_value(
            "Gasoline Surcharge Settings",
            "gasoline_charge_item"
        );

        if (row.item_code === charge_item) {
            return;
        }

        await add_gasoline_charge(frm);
    }
});


async function add_gasoline_charge(frm) {

    const settings = await frappe.db.get_single_value(
        "Gasoline Surcharge Settings",
        "gasoline_surcharge_"
    );

    const enabled = await frappe.db.get_single_value(
        "Gasoline Surcharge Settings",
        "enabled"
    );

    const charge_item = await frappe.db.get_single_value(
        "Gasoline Surcharge Settings",
        "gasoline_charge_item"
    );

    if (
        !enabled ||
        !settings ||
        !charge_item
    ) {
        return;
    }


    // Remove existing gasoline surcharge
    const existing_rows = frm.doc.items.filter(
        row => row.item_code === charge_item
    );

    existing_rows.forEach(row => {
        frappe.model.clear_doc(row.doctype, row.name);
    });


    frm.refresh_field("items");


    // Make sure ERPNext has recalculated the invoice
    await frm.trigger("calculate_taxes_and_totals");


    const total = flt(frm.doc.total);

    if (!total) {
        return;
    }


    const surcharge_amount = flt(
    total * (flt(settings) / 100),
    2
);


    // Add surcharge item
    const row = frm.add_child("items");

    await frappe.model.set_value(
        row.doctype,
        row.name,
        "item_code",
        charge_item
    );

    await frappe.model.set_value(
        row.doctype,
        row.name,
        "qty",
        1
    );

    await frappe.model.set_value(
        row.doctype,
        row.name,
        "rate",
        surcharge_amount
    );


    // Store surcharge amount
    await frm.set_value(
        "gasoline_surcharge",
        surcharge_amount
    );


    frm.refresh_field("items");
    frm.refresh_field("gasoline_surcharge");


    hideRow(frm, charge_item);
}


async function hideRow(frm, value) {

    const enabled = await frappe.db.get_single_value(
        "Gasoline Surcharge Settings",
        "enabled"
    );

    if (!enabled) {
        return;
    }

    const grid_rows = frm.get_field("items").grid.grid_rows;

    grid_rows.forEach(row => {

        if (row.doc.item_code === value) {
            $(row.wrapper).hide();
        } else {
            $(row.wrapper).show();
        }

    });
}