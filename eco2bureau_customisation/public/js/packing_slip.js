async function filter_items_by_pickup_location(frm) {
    if (!frm.doc.pickup_location || !frm.doc.items?.length) {
        return;
    }

    if (frm._filtering_pickup_items) return;

    frm._filtering_pickup_items = true;

    try {
        const pickup_location = frm.doc.pickup_location;

        const original_items = [...frm.doc.items];

        const results = await Promise.all(
            original_items.map(async (row) => {
                const item_doc = await frappe.db.get_doc(
                    "Item",
                    row.item_code
                );

                const supplier_items = item_doc.supplier_items || [];

                const has_pickup_location = supplier_items.some(supplier => {
                    return supplier.supplier === pickup_location  && supplier.active == 1;
                        
                });

                console.log({
                    item: row.item_code,
                    pickup_location: pickup_location,
                    suppliers: supplier_items,
                    matched: has_pickup_location
                });

                return {
                    row: row,
                    matched: has_pickup_location
                };
            })
        );
        const valid_items = results
            .filter(result => result.matched)
            .map(result => result.row);
        frm.doc.items = valid_items;
        valid_items.forEach((row, index) => {
            row.idx = index + 1;
        });

        frm.refresh_field("items");

    } catch (error) {
        console.error("Error filtering items:", error);
    } finally {
        frm._filtering_pickup_items = false;
    }
}

async function get_pickup()
{
    let pickup_location = [];
    await frappe.call({
        method: "eco2bureau_customisation.custom_code.packing_slip.get_pickup_location",
        callback: function(r) {
            if(r.message) {
                pickup_location = r.message;
            }
        }
    })
    return pickup_location;
}

async function add_custom_buttons(frm){
    let pickup_location = await get_pickup();
    if(frm.doc.docstatus == 1)
    {
        frm.add_custom_button(__("Warehouse File"), function() {
            frappe.call({
                method: 'eco2bureau_customisation.custom_code.packing_slip.export_warehouse_file',
                args: {
                    doc:frm.doc
                },
                callback(r) {
                   
                    if(r.message=="success")
                    {
                        frappe.show_alert({
                            message: __("File Downloaded successfully"),
                            indicator: "green"
                        });
                    }
                    else
                    {
                        frappe.show_alert({
                            message: __("Customer has no shipping address"),
                            indicator: "orange"
                        });
                    }
                    
                },
                error() {
                    frappe.msgprint({
                        title: __("Error"),
                        message: __("Something went wrong"),
                        indicator: "red"
                    });
                }
            })
        });
    }
    if (frm.doc.docstatus == 1 && pickup_location.includes(frm.doc.pickup_location)) {
        
        frm.add_custom_button(__("Purchase Order"), function() {
            frappe.new_doc("Purchase Order", {}, function(po) {
                po.items = [];
                po.supplier = frm.doc.pickup_location;
                (frm.doc.items || []).forEach(function(ps_item) {
                    let po_item = frappe.model.add_child(
                        po, "Purchase Order Item", "items"
                    );

                    po_item.item_code = ps_item.item_code;
                    po_item.item_name = ps_item.item_name;
                    po_item.description = ps_item.description;
                    po_item.qty = ps_item.qty;
                    po_item.uom = ps_item.stock_uom;
                    po_item.stock_uom = ps_item.stock_uom;
                    po_item.conversion_factor = 1;
                    po_item.schedule_date = frappe.datetime.nowdate();
                });
            });
        }, __("Create"));
    }
        frm.add_custom_button(__("Sales Order"), function() {
                frappe.call({
                    method: 'eco2bureau_customisation.custom_code.packing_slip.export_order_to_excel',
                    args: {
                        docname: frm.doc.name,
                        doctype: "Packing Slip",
                        delivery_note: frm.doc.delivery_note,
                        group_order_no: frm.doc.group_order_no
                    },
                    callback: function (r) {
                    if (r.message && r.message.file_url) {
                            frappe.show_alert({
                                message: __("File attached to Packing Slip"),
                                indicator: "green"
                            });
                            frm.reload_doc(); 
                        }
                    }
                });
            
            
        }, __("Create"));

    
}

frappe.ui.form.on("Packing Slip", {
    onload_post_render: function(frm) {
        setTimeout(() => {
            filter_items_by_pickup_location(frm);
        }, 1000);
    },
    after_save: function(frm) {
        setTimeout(() => {
            add_default_star(frm);
            }, 1200);
    },
    pickup_location: function(frm) {
        setTimeout(() => {
            filter_items_by_pickup_location(frm);
        }, 1000);
    },
    validate: function(frm) {
        filter_items_by_pickup_location(frm);
    },
    refresh: function(frm) {
        add_custom_buttons(frm);
        setTimeout(() => {
        add_default_star(frm);
        }, 1200);
    }
});


async function add_default_star(frm) {
    if (cur_frm.is_dirty() || !cur_frm.doc.pickup_location) return;

    const grid = frm.fields_dict.items.grid;

    for (const row of frm.doc.items || []) {
        if (!row.item_code) continue;

        const response = await frappe.call({
            method: "eco2bureau_customisation.custom_code.packing_slip.get_default_item_pickup_location",
            args: {
                item_code: row.item_code,
                pickup_location: frm.doc.pickup_location
            }
        });
        row.is_default_item = response.message;
    }

    function render_stars() {
        grid.wrapper.find(
            '.grid-body [data-fieldname="item_code"]'
        ).each(function () {
            const $field = $(this);
            const docname = $field.closest(".grid-row").attr("data-name");

            const row = (frm.doc.items || []).find(
                r => r.name === docname
            );

            if (!row) return;

            const $link = $field.find("a").first();

            if (!$link.length) return;

            $link.removeClass("indicator green orange");

            $link.addClass(
                `indicator ${row.is_default_item ? "green" : "orange"}`
            );
        });
    }

    render_stars();

    grid.wrapper.off("render-complete.default_star")
        .on("render-complete.default_star", render_stars);
}