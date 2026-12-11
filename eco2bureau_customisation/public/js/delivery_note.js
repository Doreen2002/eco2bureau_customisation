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
                            reqd: 1,
                            get_query: function () {
                                return {
                                    query: "eco2bureau_customisation.custom_code.delivery_note.get_pick_up_location",
                                    filters: {
                                        items: (frm.doc.items || []).map(row => row.item_code)
                                    }
                                };
                            }
                        }
                        
                    ],
                    primary_action_label: __("Create Packing Slip"),
                    primary_action(values) {
                      frappe.new_doc("Packing Slip", {
                    delivery_note: frm.doc.name,
                    pickup_location: values.pickup_location
                }, async (doc) => {

                    doc.items = [];

                    for (const item of (frm.doc.items || [])) {

                        try {
                            const item_doc = await frappe.db.get_doc(
                                "Item",
                                item.item_code
                            );

                            const has_pickup_location = (item_doc.supplier_items || []).some(
                                row =>
                                    row.pickup_location === values.pickup_location &&
                                    row.default == 1
                            );

                            console.log("Item:", item.item_code,item_doc);
                            console.log("Has pickup location:", has_pickup_location);

                            if (has_pickup_location) {
                                let row = frappe.model.add_child(
                                    doc,
                                    "Packing Slip Item",
                                    "items"
                                );

                                row.item_code = item.item_code;
                                row.item_name = item.item_name;
                                row.description = item.description;
                                row.qty = item.qty;
                                row.uom = item.uom;
                                row.warehouse = item.warehouse;
                            }

        } catch (error) {
            console.error("Error fetching item:", item.item_code, error);
        }
    }

    dialog.hide();
});
                    }
                });

                dialog.show();
            });
        }
    }
});