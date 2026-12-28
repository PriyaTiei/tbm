import os
smtp = "smtp.office365.com"
# smtp = 'smtp.gmail.com'
# username= 'manuquickmail@gmail.com'
# password= 'wojynkuigxyiqaxl'
# from_email = 'manuquickmail@gmail.com'
username= "pankaj.jogi@tiei.toyota-industries.com"
password = os.getenv("EMAIL_PASSWORD")
from_email = "pankaj.jogi@tiei.toyota-industries.com"
server_url = "http://10.82.126.73:5071"
tnga_server_url = "http://10.82.126.73:5071"
gd_server_url = 'http://10.82.126.73:5050'
facility_server_url = "http://10.82.126.73:5083"

production_to_email = "yousuf@tiei.toyota-industries.com, benjamindavid.s@tiei.toyota-industries.com, priyanka.k@tiei.toyota-industries.com"
maintainance_to_email = "yousuf@tiei.toyota-industries.com, benjamindavid.s@tiei.toyota-industries.com, priyanka.k@tiei.toyota-industries.com"
facility_to_email = production_to_email
send_verifier_alerts = True
# production_to_email =  "yousuf@tiei.toyota-industries.com"
# maintainance_to_email =  "yousuf@tiei.toyota-industries.com"
