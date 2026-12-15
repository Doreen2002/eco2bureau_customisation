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
                                        items: (frm.doc.items || [])
                                        .filter(row => row.item_code && (row.packed_qty || 0) < row.qty)
                                        .map(row => row.item_code)
                                    }
                                };
                            }
                        }
                        
                    ],
                    primary_action_label: __("Create Packing Slip"),
                    primary_action: async function(values) {
                    const pickup_location = values.pickup_location; 
                    try {
                            frappe.new_doc("Packing Slip", {}, async (doc) => {
                                doc.delivery_note = frm.doc.name;
                                doc.pickup_location = pickup_location;
                                dialog.hide();
                            });
                    
                        } catch (error) {
                            console.error("Error creating Packing Slip:", error);
                            frappe.msgprint(__("Unable to create Packing Slip. Check the console for details."));
                        }
                    }
                });

                dialog.show();
            });
        }
    }
});