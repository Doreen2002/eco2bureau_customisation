import frappe
import pandas as pd
from frappe.utils import nowdate
from datetime import datetime
import os
from html.parser import HTMLParser
from openpyxl import Workbook
import json

@frappe.whitelist()
def get_default_item_pickup_location(item_code, pickup_location=None):
    is_default = 0
    pick_ups = frappe.db.get_all('Item Supplier', filters={'parent': item_code, 'default': 1, "active":1, "supplier":pickup_location}, fields=['supplier'])
    if pick_ups != []:
        is_default = 1
    return is_default


@frappe.whitelist()
def get_pickup_location():
    pickup_location = frappe.db.get_all("ECO Pickup Location", pluck="supplier")
    return pickup_location




class HTMLStripper(HTMLParser):
    def __init__(self):
        super().__init__()
        self.reset()
        self.fed = []

    def handle_data(self, d):
        self.fed.append(d)

    def get_data(self):
        return ''.join(self.fed)

def strip_html(html):
    s = HTMLStripper()
    s.feed(html or "")
    return s.get_data().strip()

@frappe.whitelist()
def export_order_to_excel(docname, doctype, delivery_note, group_order_no=None):
    if doctype == "Packing Slip":
        parent_table = "Packing Slip"
        child_table = "Packing Slip Item"
        party_field = "customer"
        party_doctype = "Customer"
        party_label = "Client Name"

    # Get party name (e.g., EcoPackaging)
    party_name = frappe.db.get_value("Delivery Note", delivery_note, party_field)
    if not party_name:
        frappe.throw(f"{party_field} not found for {doctype} {docname}")

    # Fetch Address
    address = frappe.db.sql("""
        SELECT addr.address_line1, addr.address_line2, addr.city, addr.country
        FROM `tabDynamic Link` dl
        JOIN `tabAddress` addr ON addr.name = dl.parent
        WHERE dl.link_doctype = %s AND dl.link_name = %s AND addr.disabled = 0
        ORDER BY addr.is_primary_address DESC, addr.creation DESC
        LIMIT 1
    """, (party_doctype, party_name), as_dict=True)

    address_str = "N/A"
    if address:
        addr = address[0]
        address_str = ", ".join(filter(None, [
            addr.get("address_line1"), addr.get("address_line2"),
            addr.get("city"), addr.get("country")
        ]))

    # Fetch Contact
    contact = frappe.db.sql("""
        SELECT c.first_name, c.last_name, c.phone
        FROM `tabDynamic Link` dl
        JOIN `tabContact` c ON c.name = dl.parent
        WHERE dl.link_doctype = %s AND dl.link_name = %s
        ORDER BY c.is_primary_contact DESC, c.creation DESC
        LIMIT 1
    """, (party_doctype, party_name), as_dict=True)

    contact_name = contact_phone = "N/A"
    if contact:
        c = contact[0]
        contact_name = " ".join(filter(None, [c.get("first_name"), c.get("last_name")]))
        contact_phone = c.get("phone") or "N/A"

    # Fetch items
    items = []
    if group_order_no:
        items = frappe.db.sql(f"""
            SELECT item.item_code, item.qty, item.description
            FROM `tab{child_table}` item
            JOIN `tab{parent_table}` doc ON doc.name = item.parent
            WHERE doc.group_order_no = %s
        """, (group_order_no,), as_dict=True)
    else:
        items = frappe.db.sql(f"""
            SELECT item.item_code, item.qty, item.description
            FROM `tab{child_table}` item
            JOIN `tab{parent_table}` doc ON doc.name = item.parent
            WHERE doc.name = %s
        """, (docname,), as_dict=True)

    if not items:
        frappe.throw("No items found for this order.")
    

    # Build metadata
    metadata = [
        [party_label, party_name],
        ["Address", address_str],
        ["Contact Person", contact_name],
        ["Phone", contact_phone],
        ["Order ID", docname],
        ["Date", nowdate()],
    ]

    # Prepare item rows
    item_rows = []
    for row in items:
        item_code = row.get("item_code")
        quantity = row.get("qty") or 0
        description = strip_html(row.get("description"))

        # Fetch width, length, height from Item doctype
        item_dimensions = frappe.db.get_value(
            "Item",
            item_code,
            ["width", "length", "height","weight_uom","weight_per_unit"],
            as_dict=True
        )

        item_data = {
            "Product Code": item_code,
            "Quantity": quantity,
            "Description": description,
            "Width": item_dimensions.get("width") if item_dimensions else "N/A",
            "Length": item_dimensions.get("length") if item_dimensions else "N/A",
            "Height": item_dimensions.get("height") if item_dimensions else "N/A",
            "Weight UOM": item_dimensions.get("weight_uom") if item_dimensions else "N/A",
            "Weight Per Unit": item_dimensions.get("weight_per_unit") if item_dimensions else "N/A",

        }

        item_rows.append(item_data)

    df_items = pd.DataFrame(item_rows)

    # Format filename
    today = datetime.today().strftime("%Y%m%d")
    sanitized_party_name = "".join([c for c in party_name if c.isalnum() or c in " _-"]).strip()
    file_name = f"{docname}-{sanitized_party_name}-{today}.xlsx"
    file_path = frappe.get_site_path("public", "files", file_name)

    # Write to Excel
    with pd.ExcelWriter(file_path, engine='xlsxwriter') as writer:
        workbook = writer.book
        worksheet = workbook.add_worksheet("Order Export")
        writer.sheets["Order Export"] = worksheet

        # Write metadata
        row = 0
        for field, value in metadata:
            worksheet.write(row, 0, field)
            worksheet.write(row, 1, value)
            row += 1

        # Leave 2 empty rows before order items
        row += 2

        # Write item headers
        for col_num, col_name in enumerate(df_items.columns):
            worksheet.write(row, col_num, col_name)

        # Write item rows
        for item_row in df_items.itertuples(index=False):
            row += 1
            for col_num, value in enumerate(item_row):
                worksheet.write(row, col_num, value)

    file_doc = frappe.get_doc({
    "doctype": "File",
    "file_name": file_name,
    "file_url": f"/files/{file_name}",
    "attached_to_doctype": doctype,
    "attached_to_name": docname,
    "is_private": 0
    })
    file_doc.insert(ignore_permissions=True)
    frappe.db.commit()
    if group_order_no:
        packing_slip_print = frappe.db.get_single_value("Eco2Bureau Customisation Settings",  "packing_slip_print")
        packing_slips = frappe.db.get_all("Packing Slip", filters={"group_order_no": group_order_no, "name":["!=",docname ]}, pluck="name")
        for packing_slip in packing_slips:
            pdf = frappe.get_print(
                doctype="Packing Slip",
                name=packing_slip,
                print_format=packing_slip_print,
                as_pdf=True
            )
            file_doc = frappe.get_doc({
                "doctype": "File",
                "file_name": f"{packing_slip}.pdf",
                "attached_to_doctype": "Packing Slip",
                "attached_to_name": docname,
                "content": pdf,
                "is_private": 0
            })

            file_doc.insert(ignore_permissions=True)
            frappe.db.commit()
    
    return {
        "file_url": f"/files/{file_name}",
        "file_name": file_name
    }

@frappe.whitelist()
def export_warehouse_file(doc):
    try:
        doc = json.loads(doc)
        wb = Workbook()
        ws = wb.active
        ws.title = "Import Ship Orders"

        headers = [
            "Route",
            "Ship from Code",
            "Ship from Name (*)",
            "Ship from Address 1 (*)",
            "Ship from Address 2",
            "Ship from City (*)",
            "Ship from Zip (*)",
            "Ship from State (*)",
            "Ship from Country (*)",
            "Ship from Phone",
            "Ship from Email",
            "Ship to Code",
            "Ship to Name (*)",
            "Ship to Address 1 (*)",
            "Ship to Address 2",
            "Ship to City (*)",
            "Ship to Zip (*)",
            "Ship to State (*)",
            "Ship to Country (*)",
            "Ship to Instructions",
            "Ship to Phone",
            "Ship to Email",
            "Ref 1",
            "Ref 2",
            "Req Ship Date (YYYY-MM-DD) (*)",
            "Type Line 1",
            "Qty Line 1",
            "Pallets Line 1",
            "Weight Line 1",
            "Type Line 2",
            "Qty Line 2",
            "Pallets Line 2",
            "Weight Line 2",
        ]
        ws.append(headers)
        from openpyxl.styles import Font, PatternFill, Alignment

        for cell in ws[1]:
            cell.font = Font(bold=True)
            cell.fill = PatternFill(
                start_color="D9EAF7",
                end_color="D9EAF7",
                fill_type="solid"
            )
            cell.alignment = Alignment(horizontal="center")
        
        for column in ws.columns:
            ws.column_dimensions[column[0].column_letter].width = 22
        delivery_note = frappe.get_doc("Delivery Note", doc.get("delivery_note"))
        sales_order = delivery_note.get("items")[0].get("against_sales_order")
        sales_order_doc = frappe.get_doc("Sales Order", sales_order)
        customer_address_link = frappe.db.get_value("Dynamic Link", {"parenttype": "Address","link_doctype": "Customer", "link_name":doc.get("customer")}, "parent")
        if customer_address_link:
            address = frappe.get_doc("Address", customer_address_link)
            if address and address.is_shipping_address:
                ws.append([
                        "",
                        "",
                        "",
                        address.get("address_line1"),
                        address.get("address_line2"),
                        address.get("city"),
                        address.get("pincode"),
                        address.get("state"),
                        address.get("country"),
                        address.get("phone"),
                        address.get("email_id"),
                        "",
                        "",
                        address.get("address_line1"),
                        address.get("address_line2"),
                        address.get("city"),
                        address.get("pincode"),
                        address.get("state"),
                        address.get("country"),
                        sales_order_doc.get("delivery_instructions"),
                        address.get("phone"),
                        address.get("email_id"),
                        "",
                        "",
                        delivery_note.get("delivery_date").strftime("%Y-%m-%d") if isinstance(delivery_note.get("delivery_date"), datetime) else delivery_note.get("delivery_date"),
                        doc.items[0].description if doc.items else "",
                        doc.items[0].qty if doc.items else 0,
                        "",
                        doc.items[0].weight if doc.items else 0,
                    ])

                wb.save("Import-ship-orders.xlsx")
                return 'success'
            else:
                return 'error'
        else:
            return 'error'
    except Exception as e:
        frappe.throw(f"{e}")
        return 'error'