# Third-party material

This package holds constants and properties of materials from `@sulur/stemblocks-data`. Some of them come from OpenStax, CoolProp and the Modelica Buildings Library, whose notices follow. The other sources are in the public domain, or gave only single published facts. [SOURCES.md](https://github.com/sulurdotdev/stemblocks/blob/main/packages/data/SOURCES.md) names them all.

## OpenStax

Selected facts adapted from OpenStax University Physics, volumes 1 to 3, and Chemistry 2e, Rice University. The linked snapshots use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source list links to each module. Names and units were shortened. Generic metals have no Poisson’s ratio, because the rounded moduli give a wrong one. The wet rubber record uses the midpoint of each interval. Solid and liquid specific heats from `m58387` are recorded as `cp` (1 atm) rather than `cv` (correcting a footnote typo in the textbook). Latent heats of fusion and vaporization come from `m58388` for common substances where the table agrees with standard thermochemical references, and temperature coefficients of resistivity come from `m58731`. The OpenStax facts retain their attribution.

The modules:

- [Stress, Strain, and Elastic Modulus](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58342/index.cnxml)
- [Resistivity and Resistance](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58731/index.cnxml)
- [Thermal Expansion](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58386/index.cnxml)
- [Heat Transfer, Specific Heat, and Calorimetry](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58387/index.cnxml)
- [Mechanisms of Heat Transfer](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58389/index.cnxml)
- [Friction](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58304/index.cnxml)
- [The Propagation of Light](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58505/index.cnxml)
- [Molecular Model of a Dielectric](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58452/index.cnxml)
- [Band Theory of Solids](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58599/index.cnxml)
- [Ionization Constants of Weak Acids](https://github.com/OpenStax/osbooks-chemistry-bundle/blob/f1f1298acc9d18adde4ce54cad4a0902aa05e48b/modules/m68866/index.cnxml)
- [Standard Thermodynamic Properties for Selected Substances](https://github.com/OpenStax/osbooks-chemistry-bundle/blob/f1f1298acc9d18adde4ce54cad4a0902aa05e48b/modules/m68865/index.cnxml)
- [Standard Electrode (Half-Cell) Potentials](https://github.com/OpenStax/osbooks-chemistry-bundle/blob/f1f1298acc9d18adde4ce54cad4a0902aa05e48b/modules/m68870/index.cnxml)
- [Phase Changes](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58388/index.cnxml)
- [Fluids, Density, and Pressure](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58353/index.cnxml)
- [Viscosity and Turbulence](https://github.com/OpenStax/osbooks-university-physics-bundle/blob/06cc8042e552a2770ea463cd8fecb2e0e9601c7b/modules/m58359/index.cnxml)

## CoolProp

MIT License

Copyright (c) 2012-2018 Ian H. Bell and other CoolProp developers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Buildings

Modelica Buildings Library. Copyright (c) 1998-2026
Modelica Association,
International Building Performance Simulation Association (IBPSA),
The Regents of the University of California, through Lawrence Berkeley National Laboratory
(subject to receipt of any required approvals from the U.S. Dept. of Energy) and
contributors.
All rights reserved.


NOTICE.  This Software was developed under funding from the U.S. Department of Energy and
the U.S. Government consequently retains certain rights.
As such, the U.S. Government has been granted for itself and others acting on its behalf
a paid-up, nonexclusive, irrevocable, worldwide license in the Software
to reproduce, distribute copies to the public, prepare derivative works, and
perform publicly and display publicly, and to permit other to do so.


Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:



Redistributions of source code must retain the above copyright notice,
this list of conditions and the following disclaimer.


Redistributions in binary form must reproduce the above copyright notice,
this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the distribution.


Neither the names of the Modelica Association,
International Building Performance Simulation Association (IBPSA),
the University of California,
Lawrence Berkeley National Laboratory,
U.S. Dept. of Energy,
nor the names of its contributors
may be used to endorse or promote products derived from this software
without specific prior written permission.



THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS
BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION)
HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT,
STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING
IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


You are under no obligation whatsoever to provide any bug fixes, patches,
or upgrades to the features, functionality or performance of the source code
("Enhancements") to anyone; however, if you choose to make your Enhancements
available either publicly, or directly to Lawrence Berkeley National
Laboratory, without imposing a separate written license agreement for such
Enhancements, then you hereby grant the following license: a non-exclusive,
royalty-free perpetual license to install, use, modify, prepare derivative
works, incorporate into other computer software, distribute, and sublicense
such enhancements or derivative works thereof, in binary and source code form.
