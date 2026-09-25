import {chromium,expect} from '@playwright/test';
const browser=await chromium.connectOverCDP('http://127.0.0.1:9224');
const page=browser.contexts()[0].pages()[0];
try {
  await expect(page.getByText('MP4 terminado y validado por FFprobe.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();
  if(await page.locator('.library-drawer').count()) await page.getByRole('button',{name:'Biblioteca de modelos',exact:true}).click();
  await page.getByRole('button',{name:'Guardar',exact:true}).click();
  await expect(page.getByText('Proyecto guardado en disco.',{exact:true})).toBeVisible();
  await page.screenshot({path:'examples/native-estudio-final.png'});
  console.log('MP4 cuadrado confirmado en UI; demo guardada y editor preparado');
}finally{await browser.close();}
