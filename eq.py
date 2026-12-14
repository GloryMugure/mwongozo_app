import phonenumbers
from phonenumbers import geocoder, carrier

number = phonenumbers.parse("+254741290160")

print("Country:", geocoder.description_for_number(number, "en"))
print("Carrier:", carrier.name_for_number(number, "en"))
print("Valid:", phonenumbers.is_valid_number(number))