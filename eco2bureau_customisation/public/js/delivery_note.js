frappe.ui.form.on("Delivery Note", {
    refresh(frm) {
        if (frm.doc.docstatus === 0) {
            frm.add_custom_button(__("Create Packing Slip"), function () {
                const dialog = new frappe.ui.Dialog({
                    title: __("Select Pickup Location"),
                    fields: [
                        {
                            fieldname: "pickup_location",
                            label: __("Pickup Location"),
                            fieldtype: "Link",
                            options: "Supplier",
                            reqd: 1
                        }
                    ],
                    primary_action_label: __("Create Packing Slip"),
                    primary_action(values) {
                        frappe.call({
                            method: "frappe.client.insert",
                            args: {
                                doc: {
                                    doctype: "Packing Slip",
                                    delivery_note: frm.doc.name,
                                    pickup_location: values.pickup_location,
                                    items: (frm.doc.items || []).map(item => ({
                                        item_code: item.item_code,
                                        item_name: item.item_name,
                                        description: item.description,
                                        qty: item.qty,
                                        uom: item.uom,
                                        warehouse: item.warehouse
                                    }))
                                }
                            },
                            freeze: true,
                            freeze_message: __("Creating Packing Slip..."),
                            callback(r) {
                                if (r.message) {
                                    dialog.hide();

                                    frappe.set_route(
                                        "Form",
                                        "Packing Slip",
                                        r.message.name
                                    );
                                }
                            }
                        });
                    }
                });

                dialog.show();
            });
        }
    }
});