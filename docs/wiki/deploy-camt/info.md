# ข้อมูลระบบ Portainer และพอร์ตของ CAMT

| รายการ | ค่า |
| --- | --- |
| Portainer URL | `https://dev2.camt.cmu.ac.th/` |
| Domain | `ageconnect.camt.cmu.ac.th` |
| App Stack | `ageconnect-ml-318` |
| Container port | `8080` |
| Host port | `10980` |
| ช่วง host port ที่อนุญาต | `10900` ถึง `10999` |

เก็บ username, password, access token, และ registry credential ใน password manager ที่เจ้าของระบบอนุมัติ ห้าม commit ค่าเหล่านี้ลง Git.

ก่อนใช้ Portainer ตรวจว่าบัญชีได้รับสิทธิ์เฉพาะ endpoint และ stacks ที่ Media Literacy ใช้จริง
