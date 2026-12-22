import frappe

@frappe.whitelist()
def get_default_item_pickup_location(item_code, pickup_location=None):
    is_default = 0
    pick_ups = frappe.db.get_all('Item Supplier', filters={'parent': item_code, 'default': 1, "active":1, "supplier":pickup_location}, fields=['supplier'])
    if pick_ups != []:
        is_default = 1
    return is_default


@frappe.whitelist()
def get_pickup_location():
    pickup_location = frappe.db.get_all("Pickup Location", pluck="supplier")
    return pickup_location